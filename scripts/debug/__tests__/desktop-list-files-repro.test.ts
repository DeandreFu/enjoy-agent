import { describe, expect, it, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  buildSpeechReadyFileListSummary,
  isSpeechReadyFileListSummary,
  parseScenarioArg,
  runDesktopListFilesVoiceRepro,
} from "../desktop-list-files-repro.js";

let tmpRoot: string;

beforeEach(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "voiceagent-list-repro-"));
});

afterEach(() => {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

describe("buildSpeechReadyFileListSummary", () => {
  it("creates a short non-numbered spoken summary", () => {
    const summary = buildSpeechReadyFileListSummary([
      { name: "VoiceAgent", kind: "directory" },
      { name: "debug-notes.md", kind: "file" },
      { name: "meeting-summary.txt", kind: "file" },
      { name: "audio-fixtures", kind: "directory" },
      { name: "release-checklist.md", kind: "file" },
      { name: "old-export.zip", kind: "file" },
    ]);

    expect(isSpeechReadyFileListSummary(summary)).toBe(true);
    expect(summary).not.toMatch(/1\./);
  });
});

describe("parseScenarioArg", () => {
  it("skips pnpm's separator token", () => {
    expect(parseScenarioArg(["--", "desktop-list-files-voice"])).toBe(
      "desktop-list-files-voice",
    );
  });
});

describe("runDesktopListFilesVoiceRepro", () => {
  it("records tool-call, speech-shaped, and TTS first-output evidence", async () => {
    const evidence = await runDesktopListFilesVoiceRepro("run-1", tmpRoot);

    expect(evidence).toMatchObject({
      toolName: "desktop_list_files",
      ttsFirstOutputBytes: 4096,
    });
    expect(
      fs.readFileSync(
        path.join(tmpRoot, ".debug", "logs", "run-1", "agent.ndjson"),
        "utf8",
      ),
    ).toContain("agent.response.speech_shaped");
    expect(
      fs.readFileSync(
        path.join(tmpRoot, ".debug", "logs", "run-1", "fish-speech-api.ndjson"),
        "utf8",
      ),
    ).toContain("fish-speech-api.tts.first_output");
  });
});
