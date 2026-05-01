import { describe, it, expect, vi } from "vitest";
import { ROOM_PREFIX } from "@voiceagent/shared-types";
import {
  canUseDesktopTools,
  createAgentInstructions,
  handleCompletedUserTurnPolicy,
} from "../agent.js";

vi.mock("../plugins/whisper-stt.js", () => ({
  createWhisperSTT: vi.fn().mockReturnValue({ type: "whisper-stt" }),
}));

vi.mock("../plugins/fish-tts.js", () => ({
  createFishTTS: vi.fn().mockReturnValue({ type: "fish-tts" }),
}));

vi.mock("@livekit/agents-plugin-openai", () => ({
  STT: vi.fn(),
  TTS: vi.fn(),
  LLM: vi.fn().mockImplementation(() => ({ type: "openai-llm" })),
  LLMContext: class {
    static systemMessage = vi
      .fn()
      .mockReturnValue({ role: "system", content: "" });
    constructor() {}
  },
}));

describe("ROOM_PREFIX constants", () => {
  it("has correct session prefix", () => {
    expect(ROOM_PREFIX.SESSION).toBe("session");
  });

  it("has correct desktop prefix", () => {
    expect(ROOM_PREFIX.DESKTOP).toBe("desktop");
  });

  it("has correct bridge prefix", () => {
    expect(ROOM_PREFIX.BRIDGE).toBe("bridge");
  });
});

describe("Room name detection", () => {
  it("detects bridge session from room name", () => {
    const roomName = "bridge:user-1:device-1";
    expect(roomName.startsWith(`${ROOM_PREFIX.BRIDGE}:`)).toBe(true);
  });

  it("detects session room from room name", () => {
    const roomName = "session:user-1";
    expect(roomName.startsWith(`${ROOM_PREFIX.SESSION}:`)).toBe(true);
  });

  it("detects desktop room from room name", () => {
    const roomName = "desktop:device-1";
    expect(roomName.startsWith(`${ROOM_PREFIX.DESKTOP}:`)).toBe(true);
  });
});

describe("canUseDesktopTools", () => {
  it("enables desktop tools in bridge rooms", () => {
    expect(canUseDesktopTools("bridge:user-1:device-1")).toBe(true);
  });

  it("enables desktop tools in desktop voice rooms", () => {
    expect(canUseDesktopTools("desktop:device-1")).toBe(true);
  });

  it("does not enable desktop tools in user session rooms", () => {
    expect(canUseDesktopTools("session:user-1")).toBe(false);
  });
});

describe("createAgentInstructions", () => {
  it("adds voice confidence and turn-taking policy to desktop sessions", () => {
    const instructions = createAgentInstructions({
      isBridgeSession: false,
      isDesktopToolSession: true,
    });

    expect(instructions).toContain("low-confidence");
    expect(instructions).toContain("desktop tools");
    expect(instructions).toContain(
      "Keep spoken replies under 20 Chinese characters",
    );
    expect(instructions).toMatch(/do not execute desktop tools/i);
  });
});

describe("handleCompletedUserTurnPolicy", () => {
  it("asks for confirmation and stops generation for low-confidence turns", () => {
    const say = vi.fn();

    expect(() =>
      handleCompletedUserTurnPolicy(
        { say },
        { textContent: "查询下桌面有那些实验", transcriptConfidence: 0.42 },
      ),
    ).toThrow();

    expect(say).toHaveBeenCalledWith(
      "我听到的是「查询下桌面有那些实验」，请确认？",
      {
        addToChatCtx: false,
        allowInterruptions: true,
      },
    );
  });

  it("holds and stops generation for underspecified tool commands", () => {
    const say = vi.fn();

    expect(() =>
      handleCompletedUserTurnPolicy(
        { say },
        { textContent: "帮我处理一下这些文件", transcriptConfidence: 0.93 },
      ),
    ).toThrow();

    expect(say).toHaveBeenCalledWith("我还在听，请继续说。", {
      addToChatCtx: false,
      allowInterruptions: true,
    });
  });

  it("allows complete high-confidence turns to reach planning", () => {
    const say = vi.fn();

    expect(() =>
      handleCompletedUserTurnPolicy(
        { say },
        { textContent: "帮我查看桌面有哪些文件", transcriptConfidence: 0.93 },
      ),
    ).not.toThrow();

    expect(say).not.toHaveBeenCalled();
  });
});
