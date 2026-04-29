import { defineConfig } from "vitest/config";
import path from "node:path";

export default defineConfig({
  resolve: {
    alias: {
      "@voiceagent/voice-protocol": path.resolve(
        __dirname,
        "../../packages/voice-protocol/src/index.ts",
      ),
    },
  },
  test: {
    globals: true,
    environment: "node",
    coverage: {
      provider: "v8",
      reporter: ["text", "json", "html"],
      exclude: ["dist/**", "src/__tests__/**"],
    },
  },
});
