/**
 * scripts/debug/collect-livekit-logs.ts
 *
 * Tails `docker logs -f enjoy-agent-livekit-1` and writes each line
 * normalised into the unified NDJSON schema to
 * `.debug/logs/<runId>/livekit.ndjson`.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-observability/spec.md
 *           §"Unified NDJSON log substrate".
 */

import { ulid } from "ulid";
import { findRepoRoot } from "./paths.js";
import { collectDockerServiceLogs } from "./model-service-logs.js";

function main(): void {
  const runId = process.env["DEBUG_RUN_ID"] ?? ulid();
  const root = findRepoRoot();
  const proc = collectDockerServiceLogs({
    runId,
    repoRoot: root,
    source: "livekit",
    serviceName: "livekit",
  });

  const close = async (): Promise<void> => {
    proc.kill("SIGTERM");
    process.exit(0);
  };
  process.on("SIGINT", () => void close());
  process.on("SIGTERM", () => void close());
}

main();
