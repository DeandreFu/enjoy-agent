import type { FastifyInstance } from "fastify";

export async function healthRoutes(fastify: FastifyInstance): Promise<void> {
  fastify.get("/health", {
    schema: {
      tags: ["system"],
      summary: "Health check",
      security: [],
    },
    handler: async (_request, _reply) => {
      let redisStatus: "ok" | "error" = "ok";
      try {
        await fastify.redis.ping();
      } catch {
        redisStatus = "error";
      }

      return {
        status: "ok" as const,
        uptime: process.uptime(),
        redis: redisStatus,
      };
    },
  });
}
