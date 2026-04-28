/**
 * Vitest config for the AI debug harness scripts (Node-only, no DOM).
 * Run as `pnpm vitest -c scripts/debug/vitest.config.ts` or via the
 * dedicated `@voiceagent/debug-scripts` package below.
 */
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    environment: "node",
    include: ["__tests__/**/*.test.ts"],
    globals: false,
  },
});
