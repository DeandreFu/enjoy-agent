import { z } from "zod";
import { llm } from "@livekit/agents";
import type { BridgeProcessor } from "../bridge.js";

export function createDesktopTools(bridge: BridgeProcessor): llm.ToolContext {
  return {
    desktop_read_file: llm.tool({
      description: "Read a file from the user's workspace on their desktop",
      parameters: z.object({
        path: z.string().describe("Workspace-relative file path"),
      }),
      execute: async ({ path }: { path: string }, _opts) => {
        return bridge.callTool("read_file", { path });
      },
    }),

    desktop_list_files: llm.tool({
      description: "List files in a workspace directory",
      parameters: z.object({
        directory: z
          .string()
          .describe("Directory path relative to workspace root")
          .optional(),
      }),
      execute: async (
        { directory }: { directory?: string | undefined },
        _opts,
      ) => {
        return bridge.callTool("list_files", { directory: directory ?? "." });
      },
    }),

    desktop_search_workspace: llm.tool({
      description: "Search for text content in workspace files",
      parameters: z.object({
        query: z.string().describe("Text to search for"),
        filePattern: z.string().describe("File glob pattern").optional(),
      }),
      execute: async (
        {
          query,
          filePattern,
        }: { query: string; filePattern?: string | undefined },
        _opts,
      ) => {
        return bridge.callTool("search_workspace", { query, filePattern });
      },
    }),

    desktop_run_llm_on_file: llm.tool({
      description:
        "Run an LLM analysis on a file in the workspace (requires user confirmation)",
      parameters: z.object({
        path: z.string().describe("Workspace-relative file path"),
        prompt: z.string().describe("What to analyze or do with the file"),
      }),
      execute: async (
        { path, prompt }: { path: string; prompt: string },
        _opts,
      ) => {
        return bridge.callTool("run_llm_on_file", { path, prompt });
      },
    }),
  };
}
