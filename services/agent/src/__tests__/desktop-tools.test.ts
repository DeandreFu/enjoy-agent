import { describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { createDesktopTools } from "../tools/desktop.js";
import type { BridgeProcessor } from "../bridge.js";

describe("createDesktopTools", () => {
  it("treats a null list-files directory as the workspace root", async () => {
    const callTool = vi.fn().mockResolvedValue({
      directory: ".",
      totalEntries: 0,
      entries: [],
      omittedEntries: 0,
      truncated: false,
    });
    const tools = createDesktopTools({ callTool } as BridgeProcessor);
    const listFilesTool = tools["desktop_list_files"];

    const parameters = listFilesTool.parameters as z.ZodType<unknown>;

    expect(parameters.safeParse({ directory: null }).success).toBe(true);

    await listFilesTool.execute({ directory: null }, {});

    expect(callTool).toHaveBeenCalledWith("list_files", {
      directory: ".",
      maxEntries: 12,
    });
  });

  it("returns a short speech-ready summary while preserving full file details", async () => {
    const callTool = vi.fn().mockResolvedValue({
      directory: "Desktop",
      totalEntries: 14,
      entries: [
        { name: "20230802-194701.jpg", isDirectory: false },
        { name: "apikey.md", isDirectory: false },
        { name: "Archive.zip", isDirectory: false },
        { name: "Docker", isDirectory: true },
        { name: "llamafile.jpg", isDirectory: false },
      ],
      omittedEntries: 9,
      truncated: true,
    });
    const tools = createDesktopTools({ callTool } as BridgeProcessor);
    const listFilesTool = tools["desktop_list_files"];

    const result = await listFilesTool.execute({ directory: "Desktop" }, {});

    expect(result).toMatchObject({
      speech: "桌面共有十四个项目，包括 apikey、Archive、Docker。",
      fullResult: {
        directory: "Desktop",
        totalEntries: 14,
        entries: [
          { name: "20230802-194701.jpg", isDirectory: false },
          { name: "apikey.md", isDirectory: false },
          { name: "Archive.zip", isDirectory: false },
          { name: "Docker", isDirectory: true },
          { name: "llamafile.jpg", isDirectory: false },
        ],
      },
    });
  });
});
