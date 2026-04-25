import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { generateRoomToken } from "../lib/tokens.js";
import { setDeviceOnline, getOnlineDevicesByUser } from "../lib/presence.js";
import { ROOM_NAMES } from "@voiceagent/shared-types";
import type { DesktopDevice } from "@voiceagent/shared-types";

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
        userId: z.string(),
        hostname: z.string(),
        platform: z.enum(["darwin", "win32", "linux"]),
        capabilities: z.array(z.string()),
      }),
    },
    handler: async (request, reply) => {
      const body = request.body as {
        id: string;
        userId: string;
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
