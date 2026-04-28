import fp from "fastify-plugin";
import type { FastifyInstance } from "fastify";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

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

  if (!supabaseUrl || !supabaseServiceKey) {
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
      // Validate by calling Supabase auth — works regardless of JWT secret config
      const { data, error } = await supabase.auth.getUser(token);
      if (error || !data.user) {
        fastify.log.warn({ error }, "Supabase token validation failed");
        return reply.code(401).send({ error: "Invalid token" });
      }
      request.user = {
        userId: data.user.id,
        email: data.user.email ?? "",
      };
    },
  );
});
