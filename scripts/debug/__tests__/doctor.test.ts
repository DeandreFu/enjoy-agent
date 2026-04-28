/**
 * Vitest spec for individual doctor check functions.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-runbook/spec.md
 *           §"Doctor preflight command".
 */

import { describe, expect, it, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  checkDesktopLiveKitUrl,
  checkEnvFiles,
  checkLiveKitCodecs,
  checkLiveKitNodeIp,
  checkPortFreeAsync,
} from "../doctor-checks.js";

let tmpRoot: string;

beforeEach(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "voiceagent-doctor-"));
});

afterEach(() => {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

describe("checkEnvFiles", () => {
  it("fails when required env files are missing", () => {
    const r = checkEnvFiles(tmpRoot);
    expect(r.ok).toBe(false);
    expect(r.hint).toMatch(/Missing/);
  });

  it("passes when root .env and desktop .env.local exist", () => {
    fs.mkdirSync(path.join(tmpRoot, "apps/desktop-app"), { recursive: true });
    fs.writeFileSync(path.join(tmpRoot, ".env"), "");
    fs.writeFileSync(path.join(tmpRoot, "apps/desktop-app/.env.local"), "");
    const r = checkEnvFiles(tmpRoot);
    expect(r.ok).toBe(true);
  });
});

describe("checkDesktopLiveKitUrl", () => {
  it("fails when desktop .env.local points at a remote LiveKit URL", () => {
    fs.mkdirSync(path.join(tmpRoot, "apps/desktop-app"), { recursive: true });
    fs.writeFileSync(
      path.join(tmpRoot, "apps/desktop-app/.env.local"),
      "VITE_LIVEKIT_URL=wss://live.example.com/livekit\n",
    );

    const r = checkDesktopLiveKitUrl(tmpRoot);

    expect(r.ok).toBe(false);
    expect(r.hint).toMatch(/ws:\/\/localhost:7880/);
  });

  it("passes when desktop .env.local points at local LiveKit", () => {
    fs.mkdirSync(path.join(tmpRoot, "apps/desktop-app"), { recursive: true });
    fs.writeFileSync(
      path.join(tmpRoot, "apps/desktop-app/.env.local"),
      "VITE_LIVEKIT_URL=ws://localhost:7880\n",
    );

    const r = checkDesktopLiveKitUrl(tmpRoot);

    expect(r.ok).toBe(true);
  });
});

describe("checkLiveKitNodeIp", () => {
  it("fails when livekit.yaml is missing", () => {
    const r = checkLiveKitNodeIp(tmpRoot);
    expect(r.ok).toBe(false);
  });

  it("passes when node_ip is 127.0.0.1", () => {
    const yamlDir = path.join(tmpRoot, "infra", "livekit");
    fs.mkdirSync(yamlDir, { recursive: true });
    fs.writeFileSync(
      path.join(yamlDir, "livekit.yaml"),
      "rtc:\n  node_ip: 127.0.0.1\n  use_external_ip: false\n",
    );
    const r = checkLiveKitNodeIp(tmpRoot);
    expect(r.ok).toBe(true);
  });

  it("fails when node_ip is something else", () => {
    const yamlDir = path.join(tmpRoot, "infra", "livekit");
    fs.mkdirSync(yamlDir, { recursive: true });
    fs.writeFileSync(
      path.join(yamlDir, "livekit.yaml"),
      "rtc:\n  node_ip: 0.0.0.0\n",
    );
    const r = checkLiveKitNodeIp(tmpRoot);
    expect(r.ok).toBe(false);
  });
});

describe("checkLiveKitCodecs", () => {
  it("fails when livekit.yaml is missing", () => {
    const r = checkLiveKitCodecs(tmpRoot);
    expect(r.ok).toBe(false);
  });

  it("fails when enabled_codecs is not explicitly configured", () => {
    const yamlDir = path.join(tmpRoot, "infra", "livekit");
    fs.mkdirSync(yamlDir, { recursive: true });
    fs.writeFileSync(
      path.join(yamlDir, "livekit.yaml"),
      "rtc:\n  node_ip: 127.0.0.1\nroom:\n  empty_timeout: 300\n",
    );

    const r = checkLiveKitCodecs(tmpRoot);

    expect(r.ok).toBe(false);
    expect(r.hint).toMatch(/enabled_codecs/);
  });

  it("fails when audio/red is enabled", () => {
    const yamlDir = path.join(tmpRoot, "infra", "livekit");
    fs.mkdirSync(yamlDir, { recursive: true });
    fs.writeFileSync(
      path.join(yamlDir, "livekit.yaml"),
      [
        "room:",
        "  enabled_codecs:",
        "    - mime: audio/opus",
        "    - mime: audio/red",
      ].join("\n"),
    );

    const r = checkLiveKitCodecs(tmpRoot);

    expect(r.ok).toBe(false);
    expect(r.hint).toMatch(/audio\/red/);
  });

  it("passes when audio/opus is enabled and audio/red is absent", () => {
    const yamlDir = path.join(tmpRoot, "infra", "livekit");
    fs.mkdirSync(yamlDir, { recursive: true });
    fs.writeFileSync(
      path.join(yamlDir, "livekit.yaml"),
      [
        "room:",
        "  enabled_codecs:",
        "    - mime: audio/opus",
        "    - mime: video/vp8",
      ].join("\n"),
    );

    const r = checkLiveKitCodecs(tmpRoot);

    expect(r.ok).toBe(true);
  });
});

describe("checkPortFreeAsync", () => {
  it("returns ok=true for an unbound high port", async () => {
    const r = await checkPortFreeAsync(54327);
    expect(r.ok).toBe(true);
  });
});
