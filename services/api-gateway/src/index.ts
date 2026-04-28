import Fastify from "fastify";
import cors from "@fastify/cors";
import {
  serializerCompiler,
  validatorCompiler,
} from "fastify-type-provider-zod";
import authPlugin from "./plugins/auth.js";
import redisPlugin from "./plugins/redis.js";
import livekitPlugin from "./plugins/livekit.js";
import openapiPlugin from "./plugins/openapi.js";
import { healthRoutes } from "./routes/health.js";
import { roomRoutes } from "./routes/rooms.js";
import { bridgeRoutes } from "./routes/bridge.js";
import { eventsRoutes } from "./routes/events.js";
import { createDebugSink } from "./lib/debug-sink.js";

export async function buildApp(): Promise<ReturnType<typeof Fastify>> {
  const fastify = Fastify({
    logger: {
      level: process.env["NODE_ENV"] === "test" ? "silent" : "info",
    },
  });

  fastify.setValidatorCompiler(validatorCompiler);
  fastify.setSerializerCompiler(serializerCompiler);

  // Conditional NDJSON debug sink — fan-out fastify request lifecycle to
  // .debug/logs/<DEBUG_RUN_ID>/api-gateway.ndjson. No-op in production
  // and when DEBUG_RUN_ID is unset.
  const debugSink = createDebugSink();
  if (debugSink) {
    fastify.addHook("onRequest", async (req) => {
      debugSink.write("info", "api.request", {
        method: req.method,
        url: req.url,
        reqId: req.id,
      });
    });
    fastify.addHook("onResponse", async (req, reply) => {
      debugSink.write("info", "api.response", {
        method: req.method,
        url: req.url,
        statusCode: reply.statusCode,
        reqId: req.id,
      });
    });
    fastify.addHook("onError", async (req, _reply, err) => {
      debugSink.write("error", "api.error", {
        method: req.method,
        url: req.url,
        message: err.message,
        reqId: req.id,
      });
    });
    fastify.addHook("onClose", async () => {
      debugSink.close();
    });
  }

  await fastify.register(cors, { origin: true });
  await fastify.register(openapiPlugin);
  await fastify.register(redisPlugin);
  await fastify.register(livekitPlugin);
  await fastify.register(authPlugin);

  await fastify.register(healthRoutes);
  await fastify.register(roomRoutes);
  await fastify.register(bridgeRoutes);
  await fastify.register(eventsRoutes);

  return fastify;
}

// Start server only when this is the main entry point
const isMain = import.meta.url === `file://${process.argv[1]}`;

if (isMain) {
  const app = await buildApp();
  const port = Number(process.env["PORT"] ?? 3000);
  await app.listen({ host: "0.0.0.0", port });
  app.log.info(`API Gateway listening on port ${port}`);
}
