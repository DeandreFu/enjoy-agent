import { describe, it, expect, vi } from "vitest";
import { buildApp } from "../index.js";

const mockRedis = {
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
};

vi.mock("../plugins/redis.js", async () => {
  const fp = (await import("fastify-plugin")).default;
  return {
    default: fp(async (fastify: any) => {
      fastify.decorate("redis", mockRedis);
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
    token: "mock-bridge-token",
    url: "ws://livekit:7880",
    roomName: "bridge:user-1:device-1",
  }),
}));

describe("POST /api/bridge/initiate", () => {
  it("returns 404 when device is not online", async () => {
    mockRedis.get.mockResolvedValueOnce(null);
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/bridge/initiate",
      headers: { authorization: "Bearer valid-token" },
      payload: { targetDeviceId: "device-offline" },
    });
    expect(res.statusCode).toBe(404);
    await app.close();
  });

  it("returns sessionId and token when device is online", async () => {
    const device = {
      id: "device-1",
      userId: "user-1",
      hostname: "my-pc",
      platform: "linux",
      capabilities: [],
      lastSeen: new Date().toISOString(),
      status: "online",
      createdAt: new Date().toISOString(),
    };
    mockRedis.get.mockResolvedValueOnce(JSON.stringify(device));
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/bridge/initiate",
      headers: { authorization: "Bearer valid-token" },
      payload: { targetDeviceId: "device-1" },
    });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.sessionId).toBeDefined();
    expect(body.token).toBe("mock-bridge-token");
    await app.close();
  });

  it("returns 401 without auth", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/bridge/initiate",
      payload: { targetDeviceId: "device-1" },
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });
});

describe("DELETE /api/bridge/:sessionId", () => {
  it("returns ok on valid session end", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "DELETE",
      url: "/api/bridge/sess-1",
      headers: { authorization: "Bearer valid-token" },
    });
    expect(res.statusCode).toBe(200);
    expect(res.json().ok).toBe(true);
    await app.close();
  });
});
