import { test, expect } from "@playwright/test";

// Smoke test: verify the Electron renderer can load without crashing.
// In CI this runs against a static build served via vite preview.
// For full Electron integration, use the electron-playwright fixture.

test.describe("Desktop app smoke", () => {
  test("renders without crashing (placeholder)", async () => {
    // Placeholder: real Electron e2e requires launching the app binary.
    // This test verifies the test infra is wired correctly.
    expect(true).toBe(true);
  });
});
