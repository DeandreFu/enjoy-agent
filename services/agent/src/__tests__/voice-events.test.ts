import { describe, expect, it, vi } from "vitest";
import { voice } from "@livekit/agents";
import { attachVoiceEventForwarding } from "../voice-events.js";

type Handler = (eventValue: unknown) => void;

class FakeSession {
  public readonly handlers = new Map<string, Handler>();

  public on(eventName: string, handler: Handler): void {
    this.handlers.set(eventName, handler);
  }

  public emitEvent(eventName: string, eventValue: unknown): void {
    const handler = this.handlers.get(eventName);
    if (!handler) throw new Error(`Missing handler for ${eventName}`);
    handler(eventValue);
  }
}

describe("attachVoiceEventForwarding", () => {
  it("publishes final user transcripts once", async () => {
    const session = new FakeSession();
    const publishData = vi.fn().mockResolvedValue(undefined);

    attachVoiceEventForwarding(session as voice.AgentSession, {
      localParticipant: { publishData },
    });

    session.emitEvent(voice.AgentSessionEventTypes.UserInputTranscribed, {
      type: "user_input_transcribed",
      transcript: "帮我看看今天的任务",
      isFinal: true,
      speakerId: null,
      language: "zh",
      createdAt: 1777359234000,
    });

    await Promise.resolve();

    expect(publishData).toHaveBeenCalledTimes(1);
    const transcriptPayload = JSON.parse(
      new TextDecoder().decode(publishData.mock.calls[0]?.[0]),
    ) as { type: string; transcript: string; isFinal: boolean };

    expect(transcriptPayload).toMatchObject({
      type: "voice:transcript",
      transcript: "帮我看看今天的任务",
      isFinal: true,
    });
  });

  it("publishes agent state changes", async () => {
    const session = new FakeSession();
    const publishData = vi.fn().mockResolvedValue(undefined);

    attachVoiceEventForwarding(session as voice.AgentSession, {
      localParticipant: { publishData },
    });

    session.emitEvent(voice.AgentSessionEventTypes.AgentStateChanged, {
      type: "agent_state_changed",
      oldState: "listening",
      newState: "thinking",
      createdAt: 1777359235000,
    });

    await Promise.resolve();

    const payload = JSON.parse(
      new TextDecoder().decode(publishData.mock.calls[0]?.[0]),
    ) as { type: string; newState: string };

    expect(payload).toMatchObject({
      type: "voice:agent-state",
      newState: "thinking",
    });
  });
});
