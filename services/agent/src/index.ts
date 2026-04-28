import {
  defineAgent,
  cli,
  WorkerOptions,
  type JobContext,
  type JobRequest,
  type JobProcess,
} from "@livekit/agents";
import * as silero from "@livekit/agents-plugin-silero";
import { runAgentSession } from "./agent.js";
import { createDebugSink } from "./lib/debug-sink.js";

const debugSink = createDebugSink();
const AGENT_NAME = process.env["LIVEKIT_AGENT_NAME"] ?? "voiceagent-assistant";
const RECENT_ROOM_JOB_WINDOW_MS = 15_000;
const recentRoomJobs = new Set<string>();

async function acceptSingleRecentRoomJob(job: JobRequest): Promise<void> {
  const roomKey = job.room?.sid ?? job.room?.name ?? job.id;
  if (recentRoomJobs.has(roomKey)) {
    debugSink?.write("warn", "agent.job.duplicate_rejected", {
      jobId: job.id,
      room: job.room?.name,
    });
    await job.reject();
    return;
  }

  recentRoomJobs.add(roomKey);
  setTimeout(() => {
    recentRoomJobs.delete(roomKey);
  }, RECENT_ROOM_JOB_WINDOW_MS);

  await job.accept();
}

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

cli.runApp(
  new WorkerOptions({
    agent: import.meta.filename ?? "",
    agentName: AGENT_NAME,
    numIdleProcesses: 1,
    requestFunc: acceptSingleRecentRoomJob,
  }),
);
