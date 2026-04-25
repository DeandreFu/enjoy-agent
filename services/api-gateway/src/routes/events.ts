import type { FastifyInstance } from "fastify";

export async function eventsRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get("/api/events", {
    preHandler: [fastify.authenticate],
    schema: {
      tags: ["events"],
      summary:
        "Server-Sent Events stream for device presence and bridge events",
    },
    handler: async (request, reply) => {
      const { userId } = request.user;

      reply.raw.writeHead(200, {
        "Content-Type": "text/event-stream",
        "Cache-Control": "no-cache",
        Connection: "keep-alive",
        "X-Accel-Buffering": "no",
      });

      const sendEvent = (event: string, data: unknown): void => {
        reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
      };

      // Subscribe to Redis pub/sub for user-specific events
      const subscriber = fastify.redis.duplicate();
      await subscriber.subscribe(`events:${userId}`);

      subscriber.on("message", (_channel: string, message: string) => {
        try {
          const parsed = JSON.parse(message) as {
            event: string;
            data: unknown;
          };
          sendEvent(parsed.event, parsed.data);
        } catch {
          // ignore malformed messages
        }
      });

      // Send initial heartbeat
      sendEvent("connected", { userId });

      // Cleanup on disconnect
      request.raw.on("close", () => {
        subscriber.unsubscribe().catch(() => undefined);
        subscriber.quit().catch(() => undefined);
      });

      // Keep connection open
      await new Promise<void>((resolve) => {
        request.raw.on("close", resolve);
      });
    },
  });
}
