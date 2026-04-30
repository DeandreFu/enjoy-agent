import path from "node:path";
import fs from "node:fs/promises";
import { mkdirSync } from "node:fs";
import { randomUUID } from "node:crypto";
import { createRequire } from "node:module";
import { glob } from "glob";
import { z } from "zod";
import {
  ToolAuditEntrySchema,
  ToolConfirmationResponseSchema,
  type ToolAuditEntry,
  type ToolConfirmationRequest,
  type ToolConfirmationResponse,
  type ToolResultEnvelope,
} from "@voiceagent/voice-protocol";
import {
  createConfirmationRequest,
  getDesktopToolPolicy,
  type DesktopToolPolicy,
} from "./tool.policy.js";

const require = createRequire(import.meta.url);
const log = require("electron-log") as {
  info: (...args: unknown[]) => void;
  warn: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
};

type ToolAuditDb = {
  prepare: (sql: string) => {
    run: (...args: unknown[]) => void;
    all: (...args: unknown[]) => unknown[];
  };
  exec: (sql: string) => void;
};

type BetterSqlite3Constructor = new (
  databasePath: string,
  opts?: object,
) => ToolAuditDb;

type PendingConfirmation = {
  request: ToolConfirmationRequest;
  resolve: (approved: boolean) => void;
  timer: NodeJS.Timeout;
};

export type ToolConfirmationWindow = {
  webContents: {
    send: (channel: string, payload: unknown) => void;
  };
};

const WORKSPACE_ROOT =
  process.env["WORKSPACE_ROOT"] ?? process.env["HOME"] ?? "/";

const DB_PATH =
  process.env["TOOL_AUDIT_DB"] ??
  path.join(process.env["HOME"] ?? "/tmp", ".voiceagent", "tool-audit.db");

const DEFAULT_LIST_FILES_LIMIT = 20;
const DEFAULT_SEARCH_LIMIT = 20;
const CONFIRMATION_TIMEOUT_MS = 30_000;
const MISSING_SQLITE_BINDING_MESSAGE =
  "better-sqlite3 native binding unavailable";
export const TOOL_CONFIRMATION_REQUEST_CHANNEL = "tool:confirmation-request";

const ListFilesParamsSchema = z.object({
  directory: z.string().nullable().optional(),
  maxEntries: z.number().int().min(1).max(100).optional(),
});

const PathParamSchema = z.object({
  path: z.string().min(1),
});

const WriteFileParamsSchema = z.object({
  path: z.string().min(1),
  content: z.string(),
});

const SearchWorkspaceParamsSchema = z.object({
  query: z.string().min(1),
  filePattern: z.string().min(1).optional(),
  maxResults: z.number().int().min(1).max(100).optional(),
});

const RunLlmOnFileParamsSchema = z.object({
  path: z.string().min(1),
  prompt: z.string().min(1),
});

const AuditRowSchema = z.object({
  id: z.number(),
  tool_name: z.string(),
  risk_level: z.enum(["low", "medium", "high"]),
  decision: z.enum(["allowed", "denied", "failed"]),
  audit_mode: z.enum(["metadata", "summary", "full"]),
  summary: z.string(),
  params: z.string(),
  result: z.string().nullable(),
  error: z.string().nullable(),
  timestamp: z.number(),
  duration_ms: z.number(),
  truncated: z.union([z.boolean(), z.number()]),
});

type FileListEntry = {
  name: string;
  isDirectory: boolean;
};

export type ListFilesResult = {
  directory: string;
  totalEntries: number;
  entries: FileListEntry[];
  omittedEntries: number;
  truncated: boolean;
};

type SearchWorkspaceResult = {
  query: string;
  filePattern: string;
  totalMatches: number;
  matches: Array<{
    path: string;
    line: number;
    preview: string;
  }>;
  truncated: boolean;
};

let db: ToolAuditDb | null = null;
let auditLoggingUnavailable = false;
let inMemoryAuditId = 0;
let inMemoryAuditEntries: ToolAuditEntry[] = [];
const pendingConfirmations = new Map<string, PendingConfirmation>();

function getDb(): ToolAuditDb {
  if (!db) {
    const BetterSqlite3 = require("better-sqlite3") as BetterSqlite3Constructor;
    mkdirSync(path.dirname(DB_PATH), { recursive: true });
    db = new BetterSqlite3(DB_PATH);
    db.exec(`
      CREATE TABLE IF NOT EXISTS tool_audit_entries (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tool_name TEXT NOT NULL,
        risk_level TEXT NOT NULL,
        decision TEXT NOT NULL,
        audit_mode TEXT NOT NULL,
        summary TEXT NOT NULL,
        params TEXT NOT NULL,
        result TEXT,
        error TEXT,
        timestamp INTEGER NOT NULL,
        duration_ms INTEGER NOT NULL,
        truncated INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_tool_audit_timestamp ON tool_audit_entries(timestamp);
    `);
  }
  return db;
}

function stringifyBounded(value: unknown, maxChars: number): string {
  const serialized = typeof value === "string" ? value : JSON.stringify(value);
  if (serialized.length <= maxChars) return serialized;
  return `${serialized.slice(0, maxChars)}...`;
}

function redactString(value: string): string {
  return value
    .replace(/(Bearer\s+)[A-Za-z0-9._~+/=-]{10,}/gi, "$1[REDACTED]")
    .replace(/sk-[A-Za-z0-9_-]{10,}/g, "[REDACTED]")
    .replace(
      /([A-Z0-9_]*(?:API_KEY|TOKEN|SECRET|PASSWORD)[A-Z0-9_]*\s*[:=]\s*)[^\s"',}]+/gi,
      "$1[REDACTED]",
    );
}

function redactValue(value: unknown): unknown {
  if (typeof value === "string") return redactString(value);
  if (Array.isArray(value)) return value.map((item) => redactValue(item));
  if (value && typeof value === "object") {
    const entries = Object.entries(value).map(([key, item]) => {
      if (/token|secret|password|api[-_]?key/i.test(key)) {
        return [key, "[REDACTED]"] as const;
      }
      return [key, redactValue(item)] as const;
    });
    return Object.fromEntries(entries);
  }
  return value;
}

function makeSpeechSummary(toolName: string, result: unknown): string {
  if (toolName === "list_files") {
    const parsed = z
      .object({
        directory: z.string(),
        totalEntries: z.number(),
      })
      .safeParse(result);
    if (parsed.success) {
      const location =
        parsed.data.directory === "."
          ? "workspace root"
          : parsed.data.directory;
      return `Listed ${parsed.data.totalEntries} entries in ${location}.`;
    }
  }

  if (toolName === "search_workspace") {
    const parsed = z
      .object({ query: z.string(), totalMatches: z.number() })
      .safeParse(result);
    if (parsed.success) {
      return `Found ${parsed.data.totalMatches} matches for ${parsed.data.query}.`;
    }
  }

  if (typeof result === "string") return result;
  return `${toolName} completed.`;
}

function shapeToolResult(
  toolName: string,
  result: unknown,
  policy: DesktopToolPolicy,
): ToolResultEnvelope {
  const redactedResult = redactValue(result);
  const fullSerialized = JSON.stringify(redactedResult);
  const speechRaw = redactString(makeSpeechSummary(toolName, redactedResult));
  const speechTruncated = speechRaw.length > policy.outputBudget.speechChars;
  const fullResultTruncated =
    fullSerialized.length > policy.outputBudget.fullResultChars;

  return {
    speech: speechTruncated
      ? `${speechRaw.slice(0, policy.outputBudget.speechChars)}...`
      : speechRaw,
    fullResult: fullResultTruncated
      ? {
          preview: fullSerialized.slice(0, policy.outputBudget.fullResultChars),
          truncated: true,
          originalLength: fullSerialized.length,
        }
      : redactedResult,
    audit: {
      truncated: speechTruncated || fullResultTruncated,
      speechTruncated,
      fullResultTruncated,
      originalFullResultLength: fullSerialized.length,
      speechBudget: policy.outputBudget.speechChars,
      fullResultBudget: policy.outputBudget.fullResultChars,
    },
  };
}

function auditResultForMode(
  result: ToolResultEnvelope | undefined,
  policy: DesktopToolPolicy,
): string | null {
  if (!result) return null;
  if (policy.auditMode === "metadata") return null;
  if (policy.auditMode === "summary") return result.speech;
  return stringifyBounded(
    result.fullResult,
    policy.outputBudget.fullResultChars,
  );
}

function logExecution(entry: ToolAuditEntry): void {
  const inMemoryEntry = { ...entry, id: ++inMemoryAuditId };
  inMemoryAuditEntries = [inMemoryEntry, ...inMemoryAuditEntries].slice(0, 100);
  if (auditLoggingUnavailable) return;

  try {
    const parsedEntry = ToolAuditEntrySchema.parse(entry);
    const database = getDb();
    const stmt = database.prepare(
      "INSERT INTO tool_audit_entries (tool_name, risk_level, decision, audit_mode, summary, params, result, error, timestamp, duration_ms, truncated) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)",
    );
    stmt.run(
      parsedEntry.toolName,
      parsedEntry.riskLevel,
      parsedEntry.decision,
      parsedEntry.auditMode,
      parsedEntry.summary,
      parsedEntry.params,
      parsedEntry.result,
      parsedEntry.error,
      parsedEntry.timestamp,
      parsedEntry.durationMs,
      parsedEntry.truncated ? 1 : 0,
    );
    database
      .prepare(
        "DELETE FROM tool_audit_entries WHERE id NOT IN (SELECT id FROM tool_audit_entries ORDER BY timestamp DESC LIMIT 100)",
      )
      .run();
  } catch (err) {
    auditLoggingUnavailable = true;
    const message =
      err instanceof Error &&
      err.message.includes("Could not locate the bindings file")
        ? MISSING_SQLITE_BINDING_MESSAGE
        : err instanceof Error
          ? err.message
          : String(err);
    log.info("Tool audit logging using in-memory fallback", message);
  }
}

function expandHomePath(inputPath: string): string {
  if (inputPath === "~") return process.env["HOME"] ?? WORKSPACE_ROOT;
  if (inputPath.startsWith(`~${path.sep}`)) {
    return path.join(process.env["HOME"] ?? WORKSPACE_ROOT, inputPath.slice(2));
  }
  return inputPath;
}

function createAuditEntry(input: {
  policy: DesktopToolPolicy;
  params: Record<string, unknown>;
  result: ToolResultEnvelope | undefined;
  error: string | null;
  decision: ToolAuditEntry["decision"];
  startedAt: number;
}): ToolAuditEntry {
  const timestamp = Date.now();
  const result = auditResultForMode(input.result, input.policy);
  const summary =
    input.error ?? input.result?.speech ?? "Tool execution denied.";
  return {
    toolName: input.policy.toolName,
    riskLevel: input.policy.riskLevel,
    decision: input.decision,
    auditMode: input.policy.auditMode,
    summary: redactString(summary),
    params: stringifyBounded(redactValue(input.params), 2_000),
    result,
    error: input.error ? redactString(input.error) : null,
    timestamp,
    durationMs: Math.max(0, timestamp - input.startedAt),
    truncated: input.result?.audit.truncated ?? false,
  };
}

function safeErrorMessage(error: unknown): string {
  return redactString(error instanceof Error ? error.message : String(error));
}

function previewParams(params: Record<string, unknown>): string {
  return stringifyBounded(redactValue(params), 2_000);
}

async function requireConfirmation(input: {
  policy: DesktopToolPolicy;
  params: Record<string, unknown>;
  win: ToolConfirmationWindow | null;
}): Promise<boolean> {
  if (input.policy.consent === "none") return true;
  if (!input.win) return false;

  const id = randomUUID();
  const createdAt = Date.now();
  const request = createConfirmationRequest({
    id,
    policy: input.policy,
    paramsPreview: previewParams(input.params),
    createdAt,
    expiresAt: createdAt + CONFIRMATION_TIMEOUT_MS,
  });

  const approved = await new Promise<boolean>((resolve) => {
    const timer = setTimeout(() => {
      pendingConfirmations.delete(id);
      resolve(false);
    }, CONFIRMATION_TIMEOUT_MS);
    pendingConfirmations.set(id, { request, resolve, timer });
    input.win?.webContents.send(TOOL_CONFIRMATION_REQUEST_CHANNEL, request);
  });

  return approved;
}

export function resolveSafePath(relativePath: string): string {
  const base = path.resolve(WORKSPACE_ROOT);
  const expandedPath = expandHomePath(relativePath);
  const resolved = path.isAbsolute(expandedPath)
    ? path.resolve(expandedPath)
    : path.resolve(WORKSPACE_ROOT, expandedPath);
  const relativeToBase = path.relative(base, resolved);
  if (relativeToBase.startsWith("..") || path.isAbsolute(relativeToBase)) {
    throw new Error("Path traversal detected");
  }
  return resolved;
}

function isDesktopAlias(relativePath: string): boolean {
  const normalized = relativePath.replace(/\\/g, path.sep);
  return (
    normalized === "Desktop" ||
    normalized === `Desktop${path.sep}` ||
    normalized === "~/Desktop" ||
    normalized === `~${path.sep}Desktop`
  );
}

function resolveListFilesPath(relativePath: string): string {
  if (isDesktopAlias(relativePath)) {
    return path.join(process.env["HOME"] ?? WORKSPACE_ROOT, "Desktop");
  }
  return resolveSafePath(relativePath);
}

export function getPendingToolConfirmations(): ToolConfirmationRequest[] {
  return [...pendingConfirmations.values()].map((item) => item.request);
}

export function respondToToolConfirmation(
  response: ToolConfirmationResponse,
): boolean {
  const parsedResponse = ToolConfirmationResponseSchema.parse(response);
  const pending = pendingConfirmations.get(parsedResponse.id);
  if (!pending) return false;
  clearTimeout(pending.timer);
  pendingConfirmations.delete(parsedResponse.id);
  pending.resolve(parsedResponse.approved);
  return true;
}

export async function executeTool(
  toolName: string,
  params: Record<string, unknown>,
  win: ToolConfirmationWindow | null,
): Promise<ToolResultEnvelope> {
  const startedAt = Date.now();
  const policy = getDesktopToolPolicy(toolName);
  let result: ToolResultEnvelope | undefined;
  let execError: string | null = null;
  let decision: ToolAuditEntry["decision"] = "allowed";

  try {
    const approved = await requireConfirmation({ policy, params, win });
    if (!approved) {
      decision = "denied";
      throw new Error("User denied tool execution");
    }

    const rawResult = await runTool(toolName, params);
    result = shapeToolResult(toolName, rawResult, policy);
    log.info("Tool executed", { toolName, riskLevel: policy.riskLevel });
    return result;
  } catch (err) {
    execError = safeErrorMessage(err);
    if (decision !== "denied") decision = "failed";
    log.error("Tool execution failed", { toolName, err: execError });
    throw new Error(execError);
  } finally {
    logExecution(
      createAuditEntry({
        policy,
        params,
        result,
        error: execError,
        decision,
        startedAt,
      }),
    );
  }
}

async function searchWorkspace(
  params: z.infer<typeof SearchWorkspaceParamsSchema>,
): Promise<SearchWorkspaceResult> {
  const maxResults = params.maxResults ?? DEFAULT_SEARCH_LIMIT;
  const filePattern = params.filePattern ?? "**/*";
  const files = await glob(filePattern, {
    cwd: WORKSPACE_ROOT,
    nodir: true,
    ignore: ["**/node_modules/**", "**/.git/**", "**/dist/**"],
    absolute: false,
  });
  const matches: SearchWorkspaceResult["matches"] = [];

  for (const file of files) {
    if (matches.length >= maxResults) break;
    const safe = resolveSafePath(file);
    let content: string;
    try {
      content = await fs.readFile(safe, "utf-8");
    } catch {
      continue;
    }
    const lines = content.split(/\r?\n/);
    lines.forEach((line, index) => {
      if (matches.length >= maxResults) return;
      if (!line.includes(params.query)) return;
      matches.push({
        path: file,
        line: index + 1,
        preview: line.trim().slice(0, 240),
      });
    });
  }

  return {
    query: params.query,
    filePattern,
    totalMatches: matches.length,
    matches,
    truncated: matches.length >= maxResults,
  };
}

async function runTool(
  toolName: string,
  params: Record<string, unknown>,
): Promise<unknown> {
  switch (toolName) {
    case "read_file": {
      const parsedParams = PathParamSchema.parse(params);
      const safe = resolveSafePath(parsedParams.path);
      return fs.readFile(safe, "utf-8");
    }

    case "list_files": {
      const parsedParams = ListFilesParamsSchema.parse(params);
      const dir = parsedParams.directory ?? ".";
      const maxEntries = parsedParams.maxEntries ?? DEFAULT_LIST_FILES_LIMIT;
      const safe = resolveListFilesPath(dir);
      const entries = await fs.readdir(safe, { withFileTypes: true });
      const sortedEntries = entries
        .map((entry) => ({
          name: entry.name,
          isDirectory: entry.isDirectory(),
        }))
        .sort((left, right) => left.name.localeCompare(right.name));
      const visibleEntries = sortedEntries.slice(0, maxEntries);
      return {
        directory: dir,
        totalEntries: sortedEntries.length,
        entries: visibleEntries,
        omittedEntries: Math.max(
          0,
          sortedEntries.length - visibleEntries.length,
        ),
        truncated: sortedEntries.length > visibleEntries.length,
      } satisfies ListFilesResult;
    }

    case "search_workspace": {
      return searchWorkspace(SearchWorkspaceParamsSchema.parse(params));
    }

    case "run_llm_on_file": {
      const parsedParams = RunLlmOnFileParamsSchema.parse(params);
      const safe = resolveSafePath(parsedParams.path);
      const content = await fs.readFile(safe, "utf-8");
      return {
        path: parsedParams.path,
        prompt: parsedParams.prompt,
        filePreview: content.slice(0, 4_000),
        preparedAt: Date.now(),
      };
    }

    case "write_file": {
      const parsedParams = WriteFileParamsSchema.parse(params);
      const safe = resolveSafePath(parsedParams.path);
      await fs.writeFile(safe, parsedParams.content, "utf-8");
      return { success: true };
    }

    case "delete_file": {
      const parsedParams = PathParamSchema.parse(params);
      const safe = resolveSafePath(parsedParams.path);
      await fs.rm(safe, { recursive: false });
      return { success: true };
    }

    case "create_directory": {
      const parsedParams = PathParamSchema.parse(params);
      const safe = resolveSafePath(parsedParams.path);
      await fs.mkdir(safe, { recursive: true });
      return { success: true };
    }

    case "run_command": {
      throw new Error("run_command is not enabled in this desktop build");
    }

    default:
      throw new Error(`Unknown tool: ${toolName}`);
  }
}

export function getRecentExecutions(limit = 50): ToolAuditEntry[] {
  if (auditLoggingUnavailable) {
    return inMemoryAuditEntries.slice(0, limit);
  }

  try {
    const database = getDb();
    const rows = database
      .prepare(
        "SELECT * FROM tool_audit_entries ORDER BY timestamp DESC LIMIT ?",
      )
      .all(limit);
    const records = rows.map((row) => {
      const parsedRow = AuditRowSchema.parse(row);
      return {
        id: parsedRow.id,
        toolName: parsedRow.tool_name,
        riskLevel: parsedRow.risk_level,
        decision: parsedRow.decision,
        auditMode: parsedRow.audit_mode,
        summary: parsedRow.summary,
        params: parsedRow.params,
        result: parsedRow.result,
        error: parsedRow.error,
        timestamp: parsedRow.timestamp,
        durationMs: parsedRow.duration_ms,
        truncated: Boolean(parsedRow.truncated),
      };
    });
    return records.length > 0 ? records : inMemoryAuditEntries.slice(0, limit);
  } catch {
    return inMemoryAuditEntries.slice(0, limit);
  }
}
