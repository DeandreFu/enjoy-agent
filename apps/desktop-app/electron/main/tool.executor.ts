import path from "node:path";
import fs from "node:fs/promises";
import { mkdirSync } from "node:fs";
import { dialog, BrowserWindow } from "electron";
import { createRequire } from "node:module";
import { z } from "zod";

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

const WORKSPACE_ROOT =
  process.env["WORKSPACE_ROOT"] ?? process.env["HOME"] ?? "/";

const DB_PATH =
  process.env["TOOL_AUDIT_DB"] ??
  path.join(process.env["HOME"] ?? "/tmp", ".voiceagent", "tool-audit.db");

const DEFAULT_LIST_FILES_LIMIT = 20;
const MISSING_SQLITE_BINDING_MESSAGE =
  "better-sqlite3 native binding unavailable";

const ListFilesParamsSchema = z.object({
  directory: z.string().nullable().optional(),
  maxEntries: z.number().int().min(1).max(100).optional(),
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

let db: ToolAuditDb | null = null;
let auditLoggingUnavailable = false;

function getDb(): ToolAuditDb {
  if (!db) {
    const BetterSqlite3 = require("better-sqlite3") as BetterSqlite3Constructor;
    mkdirSync(path.dirname(DB_PATH), { recursive: true });
    db = new BetterSqlite3(DB_PATH);
    db.exec(`
      CREATE TABLE IF NOT EXISTS tool_executions (
        id INTEGER PRIMARY KEY AUTOINCREMENT,
        tool_name TEXT NOT NULL,
        params TEXT NOT NULL,
        result TEXT,
        error TEXT,
        executed_at INTEGER NOT NULL
      );
      CREATE INDEX IF NOT EXISTS idx_executed_at ON tool_executions(executed_at);
    `);
  }
  return db;
}

function logExecution(
  toolName: string,
  params: Record<string, unknown>,
  result: unknown,
  error: string | null,
): void {
  if (auditLoggingUnavailable) return;

  try {
    const database = getDb();
    const stmt = database.prepare(
      "INSERT INTO tool_executions (tool_name, params, result, error, executed_at) VALUES (?, ?, ?, ?, ?)",
    );
    stmt.run(
      toolName,
      JSON.stringify(params),
      result !== undefined ? JSON.stringify(result) : null,
      error,
      Date.now(),
    );
    // Trim to last 100 executions
    database
      .prepare(
        "DELETE FROM tool_executions WHERE id NOT IN (SELECT id FROM tool_executions ORDER BY executed_at DESC LIMIT 100)",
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
    log.warn("Tool audit logging disabled", message);
  }
}

function expandHomePath(inputPath: string): string {
  if (inputPath === "~") return process.env["HOME"] ?? WORKSPACE_ROOT;
  if (inputPath.startsWith(`~${path.sep}`)) {
    return path.join(process.env["HOME"] ?? WORKSPACE_ROOT, inputPath.slice(2));
  }
  return inputPath;
}

export function resolveSafePath(relativePath: string): string {
  const base = path.resolve(WORKSPACE_ROOT);
  const expandedPath = expandHomePath(relativePath);
  const resolved = path.isAbsolute(expandedPath)
    ? path.resolve(expandedPath)
    : path.resolve(WORKSPACE_ROOT, expandedPath);
  const relativeToBase = path.relative(base, resolved);
  if (
    relativeToBase.startsWith("..") ||
    path.isAbsolute(relativeToBase)
  ) {
    throw new Error("Path traversal detected");
  }
  return resolved;
}

const WRITE_TOOLS = new Set([
  "write_file",
  "delete_file",
  "create_directory",
  "run_command",
]);
const LLM_TOOLS = new Set(["desktop_run_llm_on_file"]);

export async function executeTool(
  toolName: string,
  params: Record<string, unknown>,
  win: BrowserWindow | null,
): Promise<unknown> {
  // Confirm destructive or LLM operations
  if ((WRITE_TOOLS.has(toolName) || LLM_TOOLS.has(toolName)) && win) {
    const { response } = await dialog.showMessageBox(win, {
      type: "question",
      buttons: ["Cancel", "Allow"],
      defaultId: 1,
      cancelId: 0,
      title: "Tool Permission",
      message: `Allow AI to run "${toolName}"?`,
      detail: `Parameters: ${JSON.stringify(params, null, 2)}`,
    });
    if (response === 0) throw new Error("User cancelled tool execution");
  }

  let result: unknown;
  let execError: string | null = null;

  try {
    result = await runTool(toolName, params);
    log.info("Tool executed", { toolName, params });
    return result;
  } catch (err) {
    execError = err instanceof Error ? err.message : String(err);
    log.error("Tool execution failed", { toolName, err });
    throw err;
  } finally {
    logExecution(toolName, params, result, execError);
  }
}

async function runTool(
  toolName: string,
  params: Record<string, unknown>,
): Promise<unknown> {
  switch (toolName) {
    case "read_file": {
      const filePath = params["path"] as string;
      const safe = resolveSafePath(filePath);
      return fs.readFile(safe, "utf-8");
    }

    case "list_files": {
      const parsedParams = ListFilesParamsSchema.parse(params);
      const dir = parsedParams.directory ?? ".";
      const maxEntries = parsedParams.maxEntries ?? DEFAULT_LIST_FILES_LIMIT;
      const safe = resolveSafePath(dir);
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

    case "write_file": {
      const filePath = params["path"] as string;
      const content = params["content"] as string;
      const safe = resolveSafePath(filePath);
      await fs.writeFile(safe, content, "utf-8");
      return { success: true };
    }

    case "delete_file": {
      const filePath = params["path"] as string;
      const safe = resolveSafePath(filePath);
      await fs.rm(safe, { recursive: false });
      return { success: true };
    }

    default:
      throw new Error(`Unknown tool: ${toolName}`);
  }
}

export function getRecentExecutions(limit = 50): unknown[] {
  try {
    const database = getDb();
    return database
      .prepare(
        "SELECT * FROM tool_executions ORDER BY executed_at DESC LIMIT ?",
      )
      .all(limit);
  } catch {
    return [];
  }
}
