import { describe, expect, it, beforeEach, afterEach } from "vitest";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {
  buildDoctorState,
  computeDoctorInputHash,
  doctorModeCovers,
  evaluateDoctorCache,
  parseDoctorMode,
  readDoctorState,
  writeDoctorState,
} from "../doctor-state.js";

let tmpRoot: string;

beforeEach(() => {
  tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "voiceagent-doctor-state-"));
  fs.mkdirSync(path.join(tmpRoot, "scripts", "debug"), { recursive: true });
  fs.writeFileSync(path.join(tmpRoot, "package.json"), "{}");
  fs.writeFileSync(path.join(tmpRoot, "pnpm-lock.yaml"), "lock");
  fs.writeFileSync(path.join(tmpRoot, "docker-compose.yml"), "services: {}");
  fs.writeFileSync(
    path.join(tmpRoot, "scripts", "debug", "doctor.ts"),
    "doctor",
  );
  fs.writeFileSync(
    path.join(tmpRoot, "scripts", "debug", "doctor-checks.ts"),
    "checks",
  );
  fs.writeFileSync(
    path.join(tmpRoot, "scripts", "debug", "doctor-state.ts"),
    "state",
  );
});

afterEach(() => {
  fs.rmSync(tmpRoot, { recursive: true, force: true });
});

describe("parseDoctorMode", () => {
  it("defaults to full mode", () => {
    expect(parseDoctorMode([])).toBe("full");
  });

  it("parses an explicit quick mode", () => {
    expect(parseDoctorMode(["--mode", "quick"])).toBe("quick");
  });
});

describe("doctorModeCovers", () => {
  it("allows full results to cover quick and voice requests", () => {
    expect(doctorModeCovers("full", "quick")).toBe(true);
    expect(doctorModeCovers("full", "voice")).toBe(true);
  });

  it("does not allow quick results to cover voice requests", () => {
    expect(doctorModeCovers("quick", "voice")).toBe(false);
  });
});

describe("doctor state cache", () => {
  it("writes and reads the latest successful doctor state", () => {
    const state = buildDoctorState(tmpRoot, "full", [
      { name: "docker-daemon", ok: true },
    ]);

    writeDoctorState(tmpRoot, state);

    expect(readDoctorState(tmpRoot)).toMatchObject({ mode: "full", ok: true });
  });

  it("reuses a fresh full state for a quick request", () => {
    const state = buildDoctorState(
      tmpRoot,
      "full",
      [{ name: "docker-daemon", ok: true }],
      "2026-04-28T12:00:00.000Z",
    );
    writeDoctorState(tmpRoot, state);

    const result = evaluateDoctorCache(
      tmpRoot,
      "quick",
      new Date("2026-04-28T12:10:00.000Z"),
    );

    expect(result.status).toBe("fresh");
    expect(result.reusable).toBe(true);
  });

  it("invalidates stale state", () => {
    const state = buildDoctorState(
      tmpRoot,
      "full",
      [{ name: "docker-daemon", ok: true }],
      "2026-04-28T12:00:00.000Z",
    );
    writeDoctorState(tmpRoot, state);

    const result = evaluateDoctorCache(
      tmpRoot,
      "quick",
      new Date("2026-04-28T12:45:00.000Z"),
    );

    expect(result.status).toBe("stale");
    expect(result.reusable).toBe(false);
  });

  it("invalidates state when hashed inputs change", () => {
    const state = buildDoctorState(tmpRoot, "full", [
      { name: "docker-daemon", ok: true },
    ]);
    writeDoctorState(tmpRoot, state);
    fs.writeFileSync(
      path.join(tmpRoot, "docker-compose.yml"),
      "services:\n  livekit: {}",
    );

    const result = evaluateDoctorCache(tmpRoot, "quick");

    expect(result.status).toBe("input-changed");
    expect(result.reusable).toBe(false);
    expect(computeDoctorInputHash(tmpRoot)).not.toBe(state.inputHash);
  });
});
