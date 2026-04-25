import fp from "fastify-plugin";
import type { FastifyInstance } from "fastify";
import { RoomServiceClient } from "livekit-server-sdk";

declare module "fastify" {
  interface FastifyInstance {
    livekit: RoomServiceClient;
  }
}

export default fp(async function livekitPlugin(fastify: FastifyInstance) {
  const livekitUrl =
    process.env["LIVEKIT_INTERNAL_URL"] ?? process.env["LIVEKIT_URL"];
  const apiKey = process.env["LIVEKIT_API_KEY"];
  const apiSecret = process.env["LIVEKIT_API_SECRET"];

  if (!livekitUrl || !apiKey || !apiSecret) {
    throw new Error("Missing LiveKit environment variables");
  }

  const client = new RoomServiceClient(livekitUrl, apiKey, apiSecret);
  fastify.decorate("livekit", client);
});
