import type { FastifyInstance } from "fastify";
import { z } from "zod";
import {
  getDevice,
  setBridgeSession,
  removeBridgeSession,
} from "../lib/presence.js";
import { generateRoomToken } from "../lib/tokens.js";
import { ROOM_NAMES } from "@voiceagent/shared-types";
import { DataPacket_Kind, AgentDispatchClient } from "livekit-server-sdk";

const AGENT_NAME = process.env["LIVEKIT_AGENT_NAME"] ?? "voiceagent-assistant";

export async function bridgeRoutes(fastify: FastifyInstance): Promise<void> {
  // POST /api/bridge/initiate
  fastify.post("/api/bridge/initiate", {
    preHandler: [fastify.authenticate],
    schema: {
      tags: ["bridge"],
      summary: "Initiate a bridge call to a desktop device",
      body: z.object({ targetDeviceId: z.string() }),
    },
    handler: async (request, reply) => {
      const { targetDeviceId } = request.body as { targetDeviceId: string };
      const { userId } = request.user;

      const device = await getDevice(fastify.redis, targetDeviceId);
      if (!device || device.status !== "online") {
        return reply.code(404).send({ error: "Device not found or offline" });
      }

      const sessionId = `bridge-${Date.now()}-${Math.random().toString(36).slice(2)}`;
      const bridgeRoomName = ROOM_NAMES.bridge(userId, targetDeviceId);

      await setBridgeSession(fastify.redis, sessionId, {
        sessionId,
        userId,
        targetDeviceId,
        bridgeRoomName,
        status: "pending",
      });

      // Send call-request via LiveKit DataChannel to desktop room
      const callRequestMsg = JSON.stringify({
        type: "bridge:call-request",
        sessionId,
        fromUserId: userId,
      });

      try {
        await fastify.livekit.sendData(
          ROOM_NAMES.desktop(targetDeviceId),
          Buffer.from(callRequestMsg),
          DataPacket_Kind.RELIABLE,
          { destinationIdentities: [`desktop:${targetDeviceId}`] },
        );
      } catch (err) {
        fastify.log.error({ err }, "Failed to send bridge call-request");
      }

      const tokenResponse = await generateRoomToken(
        bridgeRoomName,
        userId,
        "publisher",
      );

      // Dispatch agent to bridge room so it is ready when participants join.
      const livekitInternalUrl =
        process.env["LIVEKIT_INTERNAL_URL"] ?? process.env["LIVEKIT_URL"];
      const apiKey = process.env["LIVEKIT_API_KEY"];
      const apiSecret = process.env["LIVEKIT_API_SECRET"];
      if (livekitInternalUrl && apiKey && apiSecret) {
        const dispatchClient = new AgentDispatchClient(
          livekitInternalUrl,
          apiKey,
          apiSecret,
        );
        dispatchClient
          .createDispatch(bridgeRoomName, AGENT_NAME)
          .catch((err: unknown) => {
            fastify.log.warn(
              { err },
              "Bridge agent dispatch failed (non-fatal)",
            );
          });
      }

      return {
        sessionId,
        bridgeRoomName,
        token: tokenResponse.token,
      };
    },
  });

  // DELETE /api/bridge/:sessionId
  fastify.delete("/api/bridge/:sessionId", {
    preHandler: [fastify.authenticate],
    schema: {
      tags: ["bridge"],
      summary: "End a bridge session",
      params: z.object({ sessionId: z.string() }),
    },
    handler: async (request, reply) => {
      const { sessionId } = request.params as { sessionId: string };
      const { userId } = request.user;

      // Send hangup to participants
      const hangupMsg = JSON.stringify({ type: "bridge:hangup", sessionId });
      const bridgeRoomName = ROOM_NAMES.bridge(userId, sessionId);

      try {
        await fastify.livekit.sendData(
          bridgeRoomName,
          Buffer.from(hangupMsg),
          DataPacket_Kind.RELIABLE,
        );
      } catch (err) {
        fastify.log.warn({ err }, "Failed to send hangup (room may be gone)");
      }

      await removeBridgeSession(fastify.redis, sessionId);

      return { ok: true };
    },
  });
}
