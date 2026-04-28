import { describe, expect, it, vi } from "vitest";
import path from "node:path";
import fs from "node:fs/promises";
import os from "node:os";

vi.mock("electron", () => ({
  dialog: { showMessageBox: vi.fn() },
  BrowserWindow: class BrowserWindow {},
}));

async function loadToolExecutor(env: {
  home: string;
  workspaceRoot?: string;
  toolAuditDb?: string;
}): Promise<typeof import("../tool.executor.js")> {
  vi.resetModules();
  process.env["HOME"] = env.home;
  if (env.toolAuditDb) {
    process.env["TOOL_AUDIT_DB"] = env.toolAuditDb;
  } else {
    delete process.env["TOOL_AUDIT_DB"];
  }
  if (env.workspaceRoot) {
    process.env["WORKSPACE_ROOT"] = env.workspaceRoot;
  } else {
    delete process.env["WORKSPACE_ROOT"];
  }
  return import("../tool.executor.js");
}

describe("resolveSafePath", () => {
  it("expands home-relative desktop paths when the home directory is the tool root", async () => {
    const home = path.join(path.sep, "home", "cogito");
    const { resolveSafePath } = await loadToolExecutor({ home });

    expect(resolveSafePath("~/Desktop")).toBe(path.join(home, "Desktop"));
  });

  it("keeps expanded home paths inside WORKSPACE_ROOT", async () => {
    const home = path.join(path.sep, "home", "cogito");
    const workspaceRoot = path.join(home, "Desktop", "Workshop");
    const { resolveSafePath } = await loadToolExecutor({
      home,
      workspaceRoot,
    });

    expect(() => resolveSafePath("~/Desktop")).toThrow(
      "Path traversal detected",
    );
  });
});

describe("executeTool", () => {
  it("returns a bounded file list summary", async () => {
    const workspaceRoot = await fs.mkdtemp(
      path.join(os.tmpdir(), "voiceagent-tools-"),
    );
    const toolAuditDb = path.join(workspaceRoot, ".voiceagent", "audit.db");
    await fs.writeFile(path.join(workspaceRoot, "a.txt"), "a");
    await fs.writeFile(path.join(workspaceRoot, "b.txt"), "b");
    await fs.writeFile(path.join(workspaceRoot, "c.txt"), "c");

    const { executeTool } = await loadToolExecutor({
      home: workspaceRoot,
      workspaceRoot,
      toolAuditDb,
    });

    const result = await executeTool("list_files", { maxEntries: 2 }, null);

    expect(result).toMatchObject({
      directory: ".",
      totalEntries: 3,
      omittedEntries: 1,
      truncated: true,
      entries: [
        { name: "a.txt", isDirectory: false },
        { name: "b.txt", isDirectory: false },
      ],
    });
  });

  it("continues executing tools when audit logging is unavailable", async () => {
    const workspaceRoot = await fs.mkdtemp(
      path.join(os.tmpdir(), "voiceagent-tools-"),
    );
    const toolAuditDb = path.join(workspaceRoot, ".voiceagent", "audit.db");
    await fs.writeFile(path.join(workspaceRoot, "a.txt"), "a");

    const { executeTool } = await loadToolExecutor({
      home: workspaceRoot,
      workspaceRoot,
      toolAuditDb,
    });

    const result = await executeTool("list_files", { maxEntries: 1 }, null);

    expect(result).toMatchObject({
      totalEntries: 1,
      entries: [{ name: "a.txt", isDirectory: false }],
    });
  });
});
