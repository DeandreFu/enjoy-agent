import { beforeEach, describe, expect, it, vi } from "vitest";
import path from "node:path";
import fs from "node:fs/promises";
import os from "node:os";
import type { ToolConfirmationWindow } from "../tool.executor.js";

vi.mock("electron", () => ({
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

async function createWorkspace(): Promise<{
  workspaceRoot: string;
  toolAuditDb: string;
}> {
  const workspaceRoot = await fs.mkdtemp(
    path.join(os.tmpdir(), "voiceagent-tools-"),
  );
  return {
    workspaceRoot,
    toolAuditDb: path.join(workspaceRoot, ".voiceagent", "audit.db"),
  };
}

function createTestWindow(): ToolConfirmationWindow {
  return {
    webContents: {
      send: vi.fn(() => undefined),
    },
  };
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
  beforeEach(() => {
    vi.useRealTimers();
  });

  it("lists the user's Desktop folder through the Desktop alias", async () => {
    const home = await fs.mkdtemp(path.join(os.tmpdir(), "voiceagent-home-"));
    const workspaceRoot = await fs.mkdtemp(
      path.join(os.tmpdir(), "voiceagent-workspace-"),
    );
    const desktop = path.join(home, "Desktop");
    await fs.mkdir(desktop);
    await fs.writeFile(path.join(desktop, "note.txt"), "hello");
    await fs.mkdir(path.join(desktop, "Project"));

    const { executeTool } = await loadToolExecutor({
      home,
      workspaceRoot,
      toolAuditDb: path.join(workspaceRoot, ".voiceagent", "audit.db"),
    });

    const result = await executeTool(
      "list_files",
      { directory: "Desktop" },
      null,
    );

    expect(result.fullResult).toMatchObject({
      directory: "Desktop",
      totalEntries: 2,
      entries: [
        { name: "note.txt", isDirectory: false },
        { name: "Project", isDirectory: true },
      ],
    });
  });

  it("returns a bounded envelope for allowed low-risk tools", async () => {
    const { workspaceRoot, toolAuditDb } = await createWorkspace();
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
      speech: "Listed 3 entries in workspace root.",
      fullResult: {
        directory: ".",
        totalEntries: 3,
        omittedEntries: 1,
        truncated: true,
        entries: [
          { name: "a.txt", isDirectory: false },
          { name: "b.txt", isDirectory: false },
        ],
      },
      audit: {
        truncated: false,
      },
    });
  });

  it("rejects unknown tools before execution", async () => {
    const { workspaceRoot, toolAuditDb } = await createWorkspace();
    const { executeTool } = await loadToolExecutor({
      home: workspaceRoot,
      workspaceRoot,
      toolAuditDb,
    });

    await expect(executeTool("unknown_tool", {}, null)).rejects.toThrow(
      "No desktop tool policy registered for unknown_tool",
    );
  });

  it("redacts secrets in speech and full results", async () => {
    const { workspaceRoot, toolAuditDb } = await createWorkspace();
    await fs.writeFile(
      path.join(workspaceRoot, "secret.txt"),
      "OPENAI_API_KEY=sk-testSecretValue1234567890",
    );

    const { executeTool } = await loadToolExecutor({
      home: workspaceRoot,
      workspaceRoot,
      toolAuditDb,
    });

    const result = await executeTool("read_file", { path: "secret.txt" }, null);

    expect(result.speech).toContain("OPENAI_API_KEY=[REDACTED]");
    expect(result.fullResult).toBe("OPENAI_API_KEY=[REDACTED]");
    expect(JSON.stringify(result)).not.toContain("sk-testSecretValue");
  });

  it("caps large full results with truncation metadata", async () => {
    const { workspaceRoot, toolAuditDb } = await createWorkspace();
    await fs.writeFile(path.join(workspaceRoot, "large.txt"), "x".repeat(9000));

    const { executeTool } = await loadToolExecutor({
      home: workspaceRoot,
      workspaceRoot,
      toolAuditDb,
    });

    const result = await executeTool("read_file", { path: "large.txt" }, null);

    expect(result.audit.fullResultTruncated).toBe(true);
    expect(result.fullResult).toMatchObject({
      truncated: true,
      originalLength: 9002,
    });
  });

  it("waits for contextBridge confirmation before running high-risk tools", async () => {
    const { workspaceRoot, toolAuditDb } = await createWorkspace();
    await fs.writeFile(path.join(workspaceRoot, "source.txt"), "old");
    const win = createTestWindow();

    const {
      executeTool,
      getPendingToolConfirmations,
      respondToToolConfirmation,
    } = await loadToolExecutor({
      home: workspaceRoot,
      workspaceRoot,
      toolAuditDb,
    });

    const promise = executeTool(
      "write_file",
      { path: "source.txt", content: "new" },
      win,
    );

    await vi.waitFor(() => {
      expect(getPendingToolConfirmations()).toHaveLength(1);
    });
    const [request] = getPendingToolConfirmations();
    expect(request.toolName).toBe("write_file");
    expect(request.paramsPreview).toContain("source.txt");

    expect(respondToToolConfirmation({ id: request.id, approved: true })).toBe(
      true,
    );

    await expect(promise).resolves.toMatchObject({
      speech: "write_file completed.",
    });
    await expect(
      fs.readFile(path.join(workspaceRoot, "source.txt"), "utf-8"),
    ).resolves.toBe("new");
  });

  it("denies high-risk tools without side effects", async () => {
    const { workspaceRoot, toolAuditDb } = await createWorkspace();
    await fs.writeFile(path.join(workspaceRoot, "source.txt"), "old");
    const win = createTestWindow();

    const {
      executeTool,
      getPendingToolConfirmations,
      respondToToolConfirmation,
    } = await loadToolExecutor({
      home: workspaceRoot,
      workspaceRoot,
      toolAuditDb,
    });

    const promise = executeTool(
      "write_file",
      { path: "source.txt", content: "new" },
      win,
    );
    const handledPromise = promise.catch((err: unknown) => err);

    await vi.waitFor(() => {
      expect(getPendingToolConfirmations()).toHaveLength(1);
    });
    const [request] = getPendingToolConfirmations();
    respondToToolConfirmation({ id: request.id, approved: false });

    await expect(handledPromise).resolves.toBeInstanceOf(Error);
    await expect(
      fs.readFile(path.join(workspaceRoot, "source.txt"), "utf-8"),
    ).resolves.toBe("old");
  });

  it("times out unanswered high-risk confirmations", async () => {
    vi.useFakeTimers();
    const { workspaceRoot, toolAuditDb } = await createWorkspace();
    await fs.writeFile(path.join(workspaceRoot, "source.txt"), "old");
    const win = createTestWindow();

    const { executeTool, getPendingToolConfirmations } = await loadToolExecutor(
      {
        home: workspaceRoot,
        workspaceRoot,
        toolAuditDb,
      },
    );

    const promise = executeTool(
      "write_file",
      { path: "source.txt", content: "new" },
      win,
    );
    const handledPromise = promise.catch((err: unknown) => err);

    await vi.waitFor(() => {
      expect(getPendingToolConfirmations()).toHaveLength(1);
    });
    await vi.advanceTimersByTimeAsync(30_000);

    await expect(handledPromise).resolves.toBeInstanceOf(Error);
    expect(getPendingToolConfirmations()).toHaveLength(0);
    await expect(
      fs.readFile(path.join(workspaceRoot, "source.txt"), "utf-8"),
    ).resolves.toBe("old");
  });

  it("records audit entries for success, denial, and failure", async () => {
    const { workspaceRoot, toolAuditDb } = await createWorkspace();
    await fs.writeFile(path.join(workspaceRoot, "ok.txt"), "hello");
    const win = createTestWindow();

    const {
      executeTool,
      getPendingToolConfirmations,
      getRecentExecutions,
      respondToToolConfirmation,
    } = await loadToolExecutor({
      home: workspaceRoot,
      workspaceRoot,
      toolAuditDb,
    });

    await executeTool("list_files", {}, null);
    const denied = executeTool("delete_file", { path: "ok.txt" }, win);
    await vi.waitFor(() => {
      expect(getPendingToolConfirmations()).toHaveLength(1);
    });
    const [request] = getPendingToolConfirmations();
    respondToToolConfirmation({ id: request.id, approved: false });
    await expect(denied).rejects.toThrow("User denied tool execution");
    await expect(
      executeTool("read_file", { path: "missing.txt" }, null),
    ).rejects.toThrow();

    const records = getRecentExecutions(10);
    expect(records.map((record) => record.decision)).toEqual([
      "failed",
      "denied",
      "allowed",
    ]);
  });
});
