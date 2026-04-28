import { describe, it, expect, vi, beforeEach } from "vitest";
import { buildApp } from "../index.js";

const { mockCreateDispatch, mockAgentDispatchClient } = vi.hoisted(() => ({
  mockCreateDispatch: vi.fn().mockResolvedValue(undefined),
  mockAgentDispatchClient: vi.fn().mockImplementation(() => ({
    createDispatch: vi
      .fn()
      .mockImplementation((...args: unknown[]) => mockCreateDispatch(...args)),
  })),
}));

vi.mock("livekit-server-sdk", () => ({
  AgentDispatchClient: mockAgentDispatchClient,
}));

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
  beforeEach(() => {
    mockCreateDispatch.mockClear();
    mockAgentDispatchClient.mockClear();
    process.env["LIVEKIT_INTERNAL_URL"] = "ws://livekit:7880";
    process.env["LIVEKIT_API_KEY"] = "devkey";
    process.env["LIVEKIT_API_SECRET"] = "secret";
  });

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

  it("dispatches an agent for publisher voice rooms", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/rooms/join",
      headers: { authorization: "Bearer valid-token" },
      payload: { roomName: "session:user-1", role: "publisher" },
    });
    expect(res.statusCode).toBe(200);
    expect(mockCreateDispatch).toHaveBeenCalledWith(
      "session:user-1",
      "voiceagent-assistant",
    );
    await app.close();
  });

  it("does not dispatch an agent for subscriber room tokens", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/rooms/join",
      headers: { authorization: "Bearer valid-token" },
      payload: { roomName: "session:user-1", role: "subscriber" },
    });
    expect(res.statusCode).toBe(200);
    expect(mockCreateDispatch).not.toHaveBeenCalled();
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

describe("POST /api/rooms/desktop/register", () => {
  beforeEach(() => {
    mockCreateDispatch.mockClear();
    mockAgentDispatchClient.mockClear();
    process.env["LIVEKIT_INTERNAL_URL"] = "ws://livekit:7880";
    process.env["LIVEKIT_API_KEY"] = "devkey";
    process.env["LIVEKIT_API_SECRET"] = "secret";
  });

  it("dispatches an agent to the desktop room after registration", async () => {
    const app = await buildApp();
    const res = await app.inject({
      method: "POST",
      url: "/api/rooms/desktop/register",
      headers: { authorization: "Bearer valid-token" },
      payload: {
        id: "device-1",
        hostname: "workstation",
        platform: "linux",
        capabilities: ["workspace_search"],
      },
    });

    expect(res.statusCode).toBe(200);
    expect(mockCreateDispatch).toHaveBeenCalledWith(
      "desktop:device-1",
      "voiceagent-assistant",
    );
    await app.close();
  });

  it("deduplicates repeated desktop room dispatches for the same server instance", async () => {
    const app = await buildApp();
    const payload = {
      id: "device-1",
      hostname: "workstation",
      platform: "linux",
      capabilities: ["workspace_search"],
    };

    const first = await app.inject({
      method: "POST",
      url: "/api/rooms/desktop/register",
      headers: { authorization: "Bearer valid-token" },
      payload,
    });
    const second = await app.inject({
      method: "POST",
      url: "/api/rooms/desktop/register",
      headers: { authorization: "Bearer valid-token" },
      payload,
    });

    expect(first.statusCode).toBe(200);
    expect(second.statusCode).toBe(200);
    expect(mockCreateDispatch).toHaveBeenCalledTimes(1);
    expect(mockCreateDispatch).toHaveBeenCalledWith(
      "desktop:device-1",
      "voiceagent-assistant",
    );
    await app.close();
  });
});
