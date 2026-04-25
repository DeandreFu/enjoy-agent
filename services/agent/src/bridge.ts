import { Room } from "livekit-client";
import { BridgeMessageSchema } from "@voiceagent/voice-protocol";
import type {
  BridgeToolCall,
  BridgeToolResult,
} from "@voiceagent/shared-types";

const DEFAULT_TIMEOUT_MS = Number(
  process.env["AGENT_TOOL_TIMEOUT_MS"] ?? 10000,
);

export class BridgeProcessor {
  private readonly pendingCalls = new Map<
    string,
    {
      resolve: (result: unknown) => void;
      reject: (err: Error) => void;
      timer: ReturnType<typeof setTimeout>;
    }
  >();
  private desktopIdentity: string | null = null;

  constructor(private readonly room: Room) {
    this.room.on("dataReceived", this.handleData.bind(this));
  }

  setDesktopIdentity(identity: string): void {
    this.desktopIdentity = identity;
  }

  private handleData(data: Uint8Array): void {
    const text = new TextDecoder().decode(data);
    let parsed: unknown;
    try {
      parsed = JSON.parse(text);
    } catch {
      return;
    }

    const result = BridgeMessageSchema.safeParse(parsed);
    if (!result.success) return;

    const msg = result.data;
    if (msg.type === "bridge:tool-result") {
      const pending = this.pendingCalls.get(msg.callId);
      if (pending) {
        clearTimeout(pending.timer);
        this.pendingCalls.delete(msg.callId);
        if (msg.error) {
          pending.reject(new Error(msg.error));
        } else {
          pending.resolve(msg.result);
        }
      }
    }
  }

  async callTool(
    toolName: string,
    params: Record<string, unknown>,
  ): Promise<unknown> {
    const callId = `call-${Date.now()}-${Math.random().toString(36).slice(2)}`;

    const msg: BridgeToolCall = {
      type: "bridge:tool-call",
      callId,
      toolName,
      params,
    };

    const data = new TextEncoder().encode(JSON.stringify(msg));

    // Register pending call BEFORE publishing to avoid race where result arrives before registration
    const resultPromise = new Promise<unknown>((resolve, reject) => {
      const timer = setTimeout(() => {
        this.pendingCalls.delete(callId);
        reject(
          new Error(
            `Tool call ${toolName} timed out after ${DEFAULT_TIMEOUT_MS}ms`,
          ),
        );
      }, DEFAULT_TIMEOUT_MS);

      this.pendingCalls.set(callId, { resolve, reject, timer });
    });

    await this.room.localParticipant.publishData(
      data,
      this.desktopIdentity
        ? { reliable: true, destinationIdentities: [this.desktopIdentity] }
        : { reliable: true },
    );

    return resultPromise;
  }

  dispose(): void {
    this.room.off("dataReceived", this.handleData.bind(this));
    for (const pending of this.pendingCalls.values()) {
      clearTimeout(pending.timer);
      pending.reject(new Error("BridgeProcessor disposed"));
    }
    this.pendingCalls.clear();
  }
}
