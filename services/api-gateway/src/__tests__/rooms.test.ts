import { describe, it, expect, vi, beforeEach } from "vitest";
import { buildApp } from "../index.js";

vi.mock("../plugins/redis.js", async () => {
  const fp = (await import("fastify-plugin")).default;
  return {
    default: fp(async (fastify: any) => {
      fastify.decorate("redis", {
        ping: vi.fn().mockResolvedValue("PONG"),
        get: vi.fn().mockResolvedValue(null),
        set: vi.fn().mockResolvedValue("OK"),
        del: vi.fn().mockResolvedValue(1),
        keys: vi.fn().mockResolvedValue([]),
        mget: vi.fn().mockResolvedValue([]),
        quit: vi.fn().mockResolvedValue("OK"),
        duplicate: vi.fn().mockReturnValue({
          subscribe: vi.fn(),
          on: vi.fn(),
          unsubscribe: vi.fn(),
          quit: vi.fn(),
        }),
      });
    }),
  };
});

vi.mock("../plugins/livekit.js", async () => {
  const fp = (await import("fastify-plugin")).default;
  return {
    default: fp(async (fastify: any) => {
      fastify.decorate("livekit", {
        sendData: vi.fn().mockResolvedValue(undefined),
      });
    }),
  };
});

vi.mock("../plugins/openapi.js", async () => {
  const fp = (await import("fastify-plugin")).default;
  return { default: fp(async () => {}) };
});

vi.mock("../plugins/auth.js", async () => {
  const fp = (await import("fastify-plugin")).default;
  return {
    default: fp(async (fastify: any) => {
      fastify.decorate("supabase", {});
      fastify.decorate("authenticate", async (request: any, reply: any) => {
        const auth = request.headers.authorization;
        if (!auth?.startsWith("Bearer valid-token")) {
          return reply.code(401).send({ error: "Invalid token" });
        }
        request.user = { userId: "user-1", email: "test@example.com" };
      });
    }),
  };
});

vi.mock("../lib/tokens.js", () => ({
  generateRoomToken: vi.fn().mockResolvedValue({
    token: "mock-livekit-token",
    url: "ws://livekit:7880",
    roomName: "session:user-1",
  }),
}));

describe("POST /api/rooms/join", () => {
  it("returns a room token for valid request", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/rooms/join",
      headers: { authorization: "Bearer valid-token" },
      payload: { roomName: "session:user-1", role: "publisher" },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.token).toBe("mock-livekit-token");
    await app.close();
  });

  it("returns 401 without auth", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/rooms/join",
      payload: { roomName: "session:user-1", role: "publisher" },
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });
});

describe("GET /api/rooms/desktop/:userId", () => {
  it("returns empty array when no devices online", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "GET",
      url: "/api/rooms/desktop/user-1",
      headers: { authorization: "Bearer valid-token" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json()).toEqual([]);
    await app.close();
  });
});
