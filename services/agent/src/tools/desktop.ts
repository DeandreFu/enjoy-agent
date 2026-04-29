import { z } from "zod";
import { llm } from "@livekit/agents";
import { ToolResultEnvelopeSchema } from "@voiceagent/voice-protocol";
import type { BridgeProcessor } from "../bridge.js";

const ListFilesResultSchema = z.object({
  directory: z.string(),
  totalEntries: z.number().int().nonnegative(),
  entries: z.array(
    z.object({
      name: z.string(),
      isDirectory: z.boolean(),
    }),
  ),
  omittedEntries: z.number().int().nonnegative(),
  truncated: z.boolean(),
});

type ListFilesResult = z.infer<typeof ListFilesResultSchema>;

type SpeechShapedListFilesResult = {
  speech: string;
  fullResult: unknown;
};

function formatCountForSpeech(count: number): string {
  const digits = ["零", "一", "二", "三", "四", "五", "六", "七", "八", "九"];
  if (count >= 0 && count < 10) return digits[count] ?? String(count);
  if (count === 10) return "十";
  if (count > 10 && count < 20) return `十${digits[count - 10]}`;
  if (count > 19 && count < 100) {
    const tens = Math.floor(count / 10);
    const ones = count % 10;
    return `${digits[tens]}十${ones === 0 ? "" : digits[ones]}`;
  }
  return String(count);
}

function speechNameForEntry(entry: {
  name: string;
  isDirectory: boolean;
}): string | null {
  const withoutExtension = entry.isDirectory
    ? entry.name
    : entry.name.replace(/\.[^.]+$/, "");
  const normalized = withoutExtension.replace(/[\-_]+/g, " ").trim();
  if (!normalized || normalized.length > 24 || /\d/.test(normalized)) {
    return null;
  }
  return normalized;
}

function formatListFilesResultForSpeech(result: ListFilesResult): string {
  const parsed = result;
  const location = parsed.directory === "Desktop" ? "桌面" : "这个目录";
  const names = parsed.entries
    .map((entry) => speechNameForEntry(entry))
    .filter((name): name is string => name !== null)
    .slice(0, 3);

  if (names.length === 0) {
    return `${location}共有${formatCountForSpeech(parsed.totalEntries)}个项目。`;
  }

  return `${location}共有${formatCountForSpeech(parsed.totalEntries)}个项目，包括 ${names.join("、")}。`;
}

function shapeListFilesResultForSpeech(
  result: unknown,
): SpeechShapedListFilesResult {
  const envelope = ToolResultEnvelopeSchema.safeParse(result);
  const parsed = ListFilesResultSchema.safeParse(
    envelope.success ? envelope.data.fullResult : result,
  );
  if (!parsed.success) {
    if (envelope.success) {
      return {
        speech: envelope.data.speech,
        fullResult: envelope.data.fullResult,
      };
    }

    throw parsed.error;
  }

  return {
    speech: formatListFilesResultForSpeech(parsed.data),
    fullResult: parsed.data,
  };
}

function preferSpeechShapedToolResult(result: unknown): unknown {
  const envelope = ToolResultEnvelopeSchema.safeParse(result);
  if (!envelope.success) return result;
  return {
    speech: envelope.data.speech,
    fullResult: envelope.data.fullResult,
  };
}

export function createDesktopTools(bridge: BridgeProcessor): llm.ToolContext {
  return {
    desktop_read_file: llm.tool({
      description: "Read a file from the user's workspace on their desktop",
      parameters: z.object({
        path: z.string().describe("Workspace-relative file path"),
      }),
      execute: async ({ path }: { path: string }, _opts) => {
        const result = await bridge.callTool("read_file", { path });
        return preferSpeechShapedToolResult(result);
      },
    }),

    desktop_list_files: llm.tool({
      description:
        "List files in a workspace directory. Use directory 'Desktop' when the user asks about desktop files. The tool returns a short speech-ready Chinese sentence; repeat it without converting it into a numbered list.",
      parameters: z.object({
        directory: z
          .string()
          .describe(
            "Directory path relative to workspace root, for example 'Desktop' for the user's desktop folder",
          )
          .nullable()
          .optional(),
      }),
      execute: async (
        { directory }: { directory?: string | null | undefined },
        _opts,
      ) => {
        const result = await bridge.callTool("list_files", {
          directory: directory ?? ".",
          maxEntries: 12,
        });
        return shapeListFilesResultForSpeech(result);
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
        const result = await bridge.callTool("search_workspace", {
          query,
          filePattern,
        });
        return preferSpeechShapedToolResult(result);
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
        const result = await bridge.callTool("run_llm_on_file", {
          path,
          prompt,
        });
        return preferSpeechShapedToolResult(result);
      },
    }),
  };
}
