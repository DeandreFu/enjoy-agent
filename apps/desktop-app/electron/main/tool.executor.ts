import path from "node:path";
import fs from "node:fs/promises";
import { dialog, BrowserWindow } from "electron";
import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const log = require("electron-log") as {
  info: (...args: unknown[]) => void;
  error: (...args: unknown[]) => void;
};

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const BetterSqlite3 = require("better-sqlite3") as new (
  path: string,
  opts?: object,
) => {
  prepare: (sql: string) => {
    run: (...args: unknown[]) => void;
    all: (...args: unknown[]) => unknown[];
  };
  exec: (sql: string) => void;
};

const WORKSPACE_ROOT =
  process.env["WORKSPACE_ROOT"] ?? process.env["HOME"] ?? "/";

const DB_PATH =
  process.env["TOOL_AUDIT_DB"] ??
  path.join(process.env["HOME"] ?? "/tmp", ".voiceagent", "tool-audit.db");

let db: InstanceType<typeof BetterSqlite3> | null = null;

function getDb(): InstanceType<typeof BetterSqlite3> {
  if (!db) {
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
    log.error("Failed to log tool execution", err);
  }
}

function resolveSafePath(relativePath: string): string {
  const base = path.resolve(WORKSPACE_ROOT);
  const resolved = path.resolve(WORKSPACE_ROOT, relativePath);
  if (!resolved.startsWith(base + path.sep) && resolved !== base) {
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
      const dir = (params["directory"] as string | undefined) ?? ".";
      const safe = resolveSafePath(dir);
      const entries = await fs.readdir(safe, { withFileTypes: true });
      return entries.map((e) => ({
        name: e.name,
        isDirectory: e.isDirectory(),
      }));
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
