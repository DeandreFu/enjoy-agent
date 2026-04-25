import { describe, it, expect, vi, beforeEach } from "vitest";
import { buildApp } from "../index.js";

// Mock plugins that need real services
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
          subscribe: vi.fn().mockResolvedValue(undefined),
          on: vi.fn(),
          unsubscribe: vi.fn().mockResolvedValue(undefined),
          quit: vi.fn().mockResolvedValue(undefined),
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
  return { default: fp(async (_fastify: any) => {}) };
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

describe("Health endpoint", () => {
  it("returns ok status without auth", async () => {
    const app = await buildApp();
    const res = await app.inject({ method: "GET", url: "/health" });
    expect(res.statusCode).toBe(200);
    const body = res.json();
    expect(body.status).toBe("ok");
    expect(typeof body.uptime).toBe("number");
    await app.close();
  });
});

describe("Authentication", () => {
  it("returns 401 for protected endpoints without token", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/rooms/join",
      payload: { roomName: "session:user-1", role: "publisher" },
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });

  it("returns 401 for invalid token", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/rooms/join",
      headers: { authorization: "Bearer bad-token" },
      payload: { roomName: "session:user-1", role: "publisher" },
    });
    expect(res.statusCode).toBe(401);
    await app.close();
  });
});
