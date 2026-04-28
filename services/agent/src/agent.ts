import { voice, llm } from "@livekit/agents";
import type { JobContext } from "@livekit/agents";
import type * as silero from "@livekit/agents-plugin-silero";
import { ROOM_PREFIX } from "@voiceagent/shared-types";
import { createSessionConfig } from "./session.js";
import { BridgeProcessor } from "./bridge.js";
import { createDesktopTools } from "./tools/desktop.js";

export async function runAgentSession(ctx: JobContext): Promise<void> {
  await ctx.connect();

  // Wait for a human participant
  await ctx.waitForParticipant();

  const roomName = ctx.room.name ?? "";
  const isBridgeSession = roomName.startsWith(`${ROOM_PREFIX.BRIDGE}:`);

  const { stt, llmModel, tts } = createSessionConfig();

  let bridgeProcessor: BridgeProcessor | null = null;
  let tools: llm.ToolContext | undefined;

  if (isBridgeSession) {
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

  const systemPrompt = isBridgeSession
    ? "You are a helpful AI assistant with access to the user's desktop workspace. Use the provided desktop tools to help the user."
    : "You are a helpful AI voice assistant.";

  const chatCtx = new llm.ChatContext();
  chatCtx.addMessage({ role: "system", content: systemPrompt });

  const agent = new voice.Agent({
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
  const session = new voice.AgentSession(vad ? { vad } : {});
  // ctx.room is already @livekit/rtc-node Room — cast to satisfy the type checker
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  await session.start({ agent, room: ctx.room as any });

  // Handle bridge hangup
  if (bridgeProcessor) {
    ctx.room.on("dataReceived", (data: Uint8Array) => {
      const text = new TextDecoder().decode(data);
      try {
        const msg = JSON.parse(text) as { type?: string };
        if (msg.type === "bridge:hangup") {
          bridgeProcessor?.dispose();
          void ctx.room.disconnect();
        }
      } catch {
        // ignore
      }
    });
  }
}
