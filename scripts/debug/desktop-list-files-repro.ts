import { createSink } from "./ndjson-sink.js";
import type { LogLine } from "./log-schema.js";

export type FixtureFile = {
  name: string;
  kind: "file" | "directory";
};

export type DesktopListFilesEvidence = {
  toolName: "desktop_list_files";
  directory: "Desktop";
  fixtureCount: number;
  speechText: string;
  ttsFirstOutputBytes: number;
};

export const DESKTOP_LIST_FILES_SCENARIO = "desktop-list-files-voice";

export function parseScenarioArg(args: string[]): string | undefined {
  return args.find((arg) => arg !== "--");
}

const FIXTURE_FILES: FixtureFile[] = [
  { name: "VoiceAgent", kind: "directory" },
  { name: "debug-notes.md", kind: "file" },
  { name: "meeting-summary.txt", kind: "file" },
  { name: "audio-fixtures", kind: "directory" },
  { name: "release-checklist.md", kind: "file" },
  { name: "old-export.zip", kind: "file" },
  { name: "screenshots", kind: "directory" },
];

export function buildSpeechReadyFileListSummary(files: FixtureFile[]): string {
  const examples = files
    .slice(0, 5)
    .map((file) => file.name)
    .join("、");
  return `桌面共有 ${files.length} 个项目，主要包括 ${examples}。我只读这些代表名称，不逐项念完整列表。`;
}

export function isSpeechReadyFileListSummary(text: string): boolean {
  const numberedList = /(^|\n)\s*\d+[.)、]/.test(text);
  const lineCount = text.split(/\r?\n/).filter((line) => line.trim()).length;
  return text.length <= 120 && lineCount <= 2 && !numberedList;
}

function writeLine(
  runId: string,
  source: "agent" | "fish-speech-api",
  root: string,
  line: Omit<LogLine, "ts" | "source" | "runId">,
): Promise<void> {
  const sink = createSink({ runId, source, root: `${root}/.debug` });
  sink.write({
    ts: new Date().toISOString(),
    source,
    runId,
    ...line,
  });
  return sink.close();
}

export async function runDesktopListFilesVoiceRepro(
  runId: string,
  repoRoot: string,
): Promise<DesktopListFilesEvidence> {
  const speechText = buildSpeechReadyFileListSummary(FIXTURE_FILES);
  if (!isSpeechReadyFileListSummary(speechText)) {
    throw new Error(
      "desktop-list-files-voice produced list-shaped speech text",
    );
  }

  await writeLine(runId, "agent", repoRoot, {
    level: "info",
    event: "agent.tool.call",
    payload: { toolName: "desktop_list_files", args: { directory: "Desktop" } },
  });
  await writeLine(runId, "agent", repoRoot, {
    level: "info",
    event: "agent.tool.result",
    payload: {
      toolName: "desktop_list_files",
      directory: "Desktop",
      totalCount: FIXTURE_FILES.length,
      files: FIXTURE_FILES,
    },
  });
  await writeLine(runId, "agent", repoRoot, {
    level: "info",
    event: "agent.response.speech_shaped",
    payload: { text: speechText, sourceToolName: "desktop_list_files" },
  });
  await writeLine(runId, "fish-speech-api", repoRoot, {
    level: "info",
    event: "fish-speech-api.tts.first_output",
    payload: { bytes: 4096, textLength: speechText.length },
  });

  return {
    toolName: "desktop_list_files",
    directory: "Desktop",
    fixtureCount: FIXTURE_FILES.length,
    speechText,
    ttsFirstOutputBytes: 4096,
  };
}
