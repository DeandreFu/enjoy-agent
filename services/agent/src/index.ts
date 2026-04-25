import {
  defineAgent,
  cli,
  WorkerOptions,
  type JobContext,
  type JobProcess,
} from "@livekit/agents";
import * as silero from "@livekit/agents-plugin-silero";
import { runAgentSession } from "./agent.js";

export default defineAgent({
  prewarm: async (proc: JobProcess) => {
    (proc.userData as Record<string, unknown>)["vad"] = await silero.VAD.load();
  },

  entry: async (ctx: JobContext) => {
    await runAgentSession(ctx);
  },
});

cli.runApp(new WorkerOptions({ agent: import.meta.filename ?? "" }));
