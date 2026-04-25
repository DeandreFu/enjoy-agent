import fp from "fastify-plugin";
import type { FastifyInstance } from "fastify";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import * as jwt from "jsonwebtoken";

declare module "fastify" {
  interface FastifyRequest {
    user: { userId: string; email: string };
  }
  interface FastifyInstance {
    authenticate: (
      request: import("fastify").FastifyRequest,
      reply: import("fastify").FastifyReply,
    ) => Promise<void>;
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    supabase: SupabaseClient<any, any, any>;
  }
}

export default fp(async function supabasePlugin(fastify: FastifyInstance) {
  const supabaseUrl = process.env["SUPABASE_URL"];
  const supabaseServiceKey = process.env["SUPABASE_SERVICE_ROLE_KEY"];
  const jwtSecret = process.env["SUPABASE_JWT_SECRET"];

  if (!supabaseUrl || !supabaseServiceKey || !jwtSecret) {
    throw new Error("Missing Supabase environment variables");
  }

  const supabase = createClient(supabaseUrl, supabaseServiceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  fastify.decorate("supabase", supabase);

  fastify.decorate(
    "authenticate",
    async (
      request: import("fastify").FastifyRequest,
      reply: import("fastify").FastifyReply,
    ) => {
      const authHeader = request.headers.authorization;
      if (!authHeader?.startsWith("Bearer ")) {
        return reply.code(401).send({ error: "Missing authorization header" });
      }
      const token = authHeader.slice(7);
      try {
        const payload = jwt.verify(token, jwtSecret, {
          algorithms: ["HS256"],
        }) as {
          sub: string;
          email: string;
        };
        request.user = { userId: payload.sub, email: payload.email };
      } catch {
        return reply.code(401).send({ error: "Invalid token" });
      }
    },
  );
});
