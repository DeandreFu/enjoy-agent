import { voice, llm } from "@livekit/agents";
import type { JobContext } from "@livekit/agents";
import type * as silero from "@livekit/agents-plugin-silero";
import { ROOM_PREFIX } from "@voiceagent/shared-types";
import { createSessionConfig } from "./session.js";
import { z } from "zod";
import { BridgeProcessor } from "./bridge.js";
import { createDesktopTools } from "./tools/desktop.js";
import { attachVoiceEventForwarding } from "./voice-events.js";
import { evaluateTranscriptForPlanning } from "./voice-interaction.js";

type VoiceTurnSpeaker = {
  say(
    text: string,
    options?: { allowInterruptions?: boolean; addToChatCtx?: boolean },
  ): unknown;
};

type CompletedUserTurnMessage = {
  readonly textContent?: string | undefined;
  readonly transcriptConfidence?: number | undefined;
};

type InterruptibleAgentSession = Pick<voice.AgentSession, "interrupt">;
type DisposableBridgeProcessor = Pick<BridgeProcessor, "dispose">;

const AgentControlMessageSchema = z.discriminatedUnion("type", [
  z.object({ type: z.literal("bridge:hangup") }),
  z.object({ type: z.literal("voice:user-interrupt") }),
]);

export function canUseDesktopTools(roomName: string): boolean {
  return (
    roomName.startsWith(`${ROOM_PREFIX.BRIDGE}:`) ||
    roomName.startsWith(`${ROOM_PREFIX.DESKTOP}:`)
  );
}

export function createAgentInstructions(input: {
  isBridgeSession: boolean;
  isDesktopToolSession: boolean;
}): string {
  const baseInstructions = input.isBridgeSession
    ? "You are a helpful AI voice assistant with access to the user's desktop workspace. Reply in concise spoken Chinese by default. For greetings or simple questions, answer in one short sentence. Use desktop tools when needed, then summarize the result briefly."
    : input.isDesktopToolSession
      ? "You are a helpful AI voice assistant with access to the user's desktop workspace through tools. Reply in concise spoken Chinese by default. When the user asks about files, folders, projects, or workspace contents, call the desktop tools first; do not claim you cannot access the desktop. If the user asks for desktop files, call desktop_list_files with directory 'Desktop'. For file-list results, repeat the tool's speech-ready sentence in simplified Chinese; do not read raw file names, extensions, quotes, or a numbered list aloud unless the user explicitly asks."
      : "You are a helpful AI voice assistant. Reply in concise spoken Chinese by default. For greetings or simple questions, answer in one short sentence. Avoid long lists unless the user asks.";

  return [
    baseInstructions,
    "Keep spoken replies under 20 Chinese characters unless the user explicitly asks for details. Do not rely on TTS token limits to shorten speech.",
    "Voice policy: if a turn is low-confidence or sounds incomplete, ask a short clarification before planning. For underspecified commands, ask the user to continue or narrow the target. Do not execute desktop tools until the user's intent and target are clear.",
  ].join("\n\n");
}

export function handleCompletedUserTurnPolicy(
  speaker: VoiceTurnSpeaker,
  message: CompletedUserTurnMessage,
): void {
  const transcript = message.textContent?.trim() ?? "";
  const decision = evaluateTranscriptForPlanning({
    transcript,
    confidence: message.transcriptConfidence,
  });

  if (decision.action === "proceed") {
    return;
  }

  const prompt =
    decision.action === "clarify" ? decision.prompt : "我还在听，请继续说。";

  speaker.say(prompt, { allowInterruptions: true, addToChatCtx: false });
  throw new voice.StopResponse();
}

export function handleAgentControlData(input: {
  data: Uint8Array;
  session: InterruptibleAgentSession;
  bridgeProcessor: DisposableBridgeProcessor | null;
  disconnectRoom: () => void | Promise<void>;
}): boolean {
  try {
    const text = new TextDecoder().decode(input.data);
    const parsed: unknown = JSON.parse(text);
    const message = AgentControlMessageSchema.safeParse(parsed);
    if (!message.success) return false;

    if (message.data.type === "voice:user-interrupt") {
      try {
        void input.session
          .interrupt({ force: true })
          .await.catch(() => undefined);
      } catch {
        // Interrupt is best-effort; a session with no active speech may reject.
      }
      return true;
    }

    if (input.bridgeProcessor) {
      input.bridgeProcessor.dispose();
    }
    void input.disconnectRoom();
    return true;
  } catch {
    return false;
  }
}

class VoiceFoundationAgent extends voice.Agent {
  override async onUserTurnCompleted(
    _chatCtx: llm.ChatContext,
    newMessage: llm.ChatMessage,
  ): Promise<void> {
    handleCompletedUserTurnPolicy(this.session, newMessage);
  }
}

export async function runAgentSession(ctx: JobContext): Promise<void> {
  await ctx.connect();

  // Wait for a human participant
  await ctx.waitForParticipant();

  const roomName = ctx.room.name ?? "";
  const isBridgeSession = roomName.startsWith(`${ROOM_PREFIX.BRIDGE}:`);
  const isDesktopToolSession = canUseDesktopTools(roomName);

  const { stt, llmModel, tts } = createSessionConfig();

  let bridgeProcessor: BridgeProcessor | null = null;
  let tools: llm.ToolContext | undefined;

  if (isDesktopToolSession) {
    bridgeProcessor = new BridgeProcessor(
      ctx.room as unknown as import("livekit-client").Room,
    );
    tools = createDesktopTools(bridgeProcessor);

    // Find desktop participant identity
    for (const [identity] of ctx.room.remoteParticipants) {
      if (identity.startsWith("desktop:")) {
        bridgeProcessor.setDesktopIdentity(identity);
        break;
      }
    }
  }

  const systemPrompt = createAgentInstructions({
    isBridgeSession,
    isDesktopToolSession,
  });

  const chatCtx = new llm.ChatContext();
  chatCtx.addMessage({ role: "system", content: systemPrompt });

  const agent = new VoiceFoundationAgent({
    instructions: systemPrompt,
    chatCtx,
    stt,
    llm: llmModel,
    tts,
    ...(tools ? { tools } : {}),
  });

  const vad = (ctx.proc.userData as Record<string, unknown>)["vad"] as
    | silero.VAD
    | undefined;
  const session = new voice.AgentSession({
    ...(vad ? { vad } : {}),
    turnHandling: {
      endpointing: { mode: "fixed", minDelay: 300, maxDelay: 1500 },
      interruption: { minDuration: 900, minWords: 1 },
      preemptiveGeneration: { maxRetries: 1 },
    },
  });
  attachVoiceEventForwarding(session, ctx.room);
  // ctx.room is already @livekit/rtc-node Room — cast to satisfy the type checker
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await session.start({ agent, room: ctx.room as any });

  ctx.room.on("dataReceived", (data: Uint8Array) => {
    handleAgentControlData({
      data,
      session,
      bridgeProcessor,
      disconnectRoom: () => ctx.room.disconnect(),
    });
  });
}
