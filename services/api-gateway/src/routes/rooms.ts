import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { generateRoomToken } from "../lib/tokens.js";
import { setDeviceOnline, getOnlineDevicesByUser } from "../lib/presence.js";
import { ROOM_NAMES } from "@voiceagent/shared-types";
import type { DesktopDevice } from "@voiceagent/shared-types";
import { AgentDispatchClient } from "livekit-server-sdk";

const DISPATCH_DEDUPE_WINDOW_MS = 60_000;
const AGENT_NAME = process.env["LIVEKIT_AGENT_NAME"] ?? "voiceagent-assistant";
const dispatchCacheByApp = new WeakMap<FastifyInstance, Map<string, number>>();

function shouldDispatchAgent(
  fastify: FastifyInstance,
  roomName: string,
): boolean {
  const now = Date.now();
  const cache = dispatchCacheByApp.get(fastify) ?? new Map<string, number>();
  dispatchCacheByApp.set(fastify, cache);

  for (const [cachedRoomName, expiresAt] of cache.entries()) {
    if (expiresAt <= now) {
      cache.delete(cachedRoomName);
    }
  }

  const cachedExpiresAt = cache.get(roomName);
  if (cachedExpiresAt && cachedExpiresAt > now) return false;

  cache.set(roomName, now + DISPATCH_DEDUPE_WINDOW_MS);
  return true;
}

function dispatchAgentToRoom(
  fastify: FastifyInstance,
  roomName: string,
  context: string,
): void {
  const livekitInternalUrl =
    process.env["LIVEKIT_INTERNAL_URL"] ?? process.env["LIVEKIT_URL"];
  const apiKey = process.env["LIVEKIT_API_KEY"];
  const apiSecret = process.env["LIVEKIT_API_SECRET"];
  if (!livekitInternalUrl || !apiKey || !apiSecret) return;
  if (!shouldDispatchAgent(fastify, roomName)) return;

  const dispatchClient = new AgentDispatchClient(
    livekitInternalUrl,
    apiKey,
    apiSecret,
  );
  dispatchClient.createDispatch(roomName, AGENT_NAME).catch((err: unknown) => {
    dispatchCacheByApp.get(fastify)?.delete(roomName);
    fastify.log.warn({ err, roomName }, `${context} agent dispatch failed`);
  });
}

export async function roomRoutes(fastify: FastifyInstance): Promise<void> {
  // POST /api/rooms/join
  fastify.post("/api/rooms/join", {
    preHandler: [fastify.authenticate],
    schema: {
      tags: ["rooms"],
      summary: "Join a LiveKit room and get a token",
      body: z.object({
        roomName: z.string(),
        role: z.enum(["publisher", "subscriber", "agent"]),
      }),
    },
    handler: async (request, reply) => {
      const { roomName, role } = request.body as {
        roomName: string;
        role: "publisher" | "subscriber" | "agent";
      };
      const { userId } = request.user;

      try {
        const tokenResponse = await generateRoomToken(roomName, userId, role);
        if (role !== "subscriber") {
          dispatchAgentToRoom(fastify, roomName, "Room join");
        }
        return tokenResponse;
      } catch (err) {
        fastify.log.error(err);
        return reply.code(500).send({ error: "Failed to generate room token" });
      }
    },
  });

  // POST /api/rooms/desktop/register
  fastify.post("/api/rooms/desktop/register", {
    preHandler: [fastify.authenticate],
    schema: {
      tags: ["rooms"],
      summary: "Register a desktop device and get a LiveKit room token",
      body: z.object({
        id: z.string(),
        hostname: z.string(),
        platform: z.enum(["darwin", "win32", "linux"]),
        capabilities: z.array(z.string()),
      }),
    },
    handler: async (request, reply) => {
      const body = request.body as {
        id: string;
        hostname: string;
        platform: "darwin" | "win32" | "linux";
        capabilities: string[];
      };
      const { userId } = request.user;

      const device: DesktopDevice = {
        ...body,
        userId,
        lastSeen: new Date().toISOString(),
        status: "online",
        createdAt: new Date().toISOString(),
        capabilities: body.capabilities as DesktopDevice["capabilities"],
      };

      await setDeviceOnline(fastify.redis, device);

      try {
        const roomName = ROOM_NAMES.desktop(body.id);
        const tokenResponse = await generateRoomToken(
          roomName,
          `desktop:${body.id}`,
          "publisher",
        );
        dispatchAgentToRoom(fastify, roomName, "Desktop room");
        return { ok: true, roomToken: tokenResponse.token };
      } catch (err) {
        fastify.log.error(err);
        return reply.code(500).send({ error: "Failed to generate room token" });
      }
    },
  });

  // GET /api/rooms/desktop/:userId
  fastify.get("/api/rooms/desktop/:userId", {
    preHandler: [fastify.authenticate],
    schema: {
      tags: ["rooms"],
      summary: "List online desktop devices for a user",
      params: z.object({ userId: z.string() }),
    },
    handler: async (request, _reply) => {
      const { userId } = request.params as { userId: string };
      return getOnlineDevicesByUser(fastify.redis, userId);
    },
  });
}
