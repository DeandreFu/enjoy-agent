import {
  defineAgent,
  cli,
  WorkerOptions,
  type JobContext,
  type JobProcess,
} from "@livekit/agents";
import * as silero from "@livekit/agents-plugin-silero";
import { runAgentSession } from "./agent.js";
import { createDebugSink } from "./lib/debug-sink.js";

const debugSink = createDebugSink();
debugSink?.write("info", "agent.worker.started", {
  pid: process.pid,
});

export default defineAgent({
  prewarm: async (proc: JobProcess) => {
    (proc.userData as Record<string, unknown>)["vad"] = await silero.VAD.load();
    debugSink?.write("info", "agent.prewarm.done");
  },

  entry: async (ctx: JobContext) => {
    debugSink?.write("info", "agent.job.entry", {
      room: ctx.room?.name,
    });
    await runAgentSession(ctx);
  },
});

cli.runApp(new WorkerOptions({ agent: import.meta.filename ?? "" }));
