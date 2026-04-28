/**
 * Spec for the unified Electron permission handler. The same handler
 * instance MUST decide both production and DEBUG_FAKE_MEDIA flows.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-e2e-harness/spec.md
 *           §"Permission flow shares production code path".
 */

import { describe, it, expect } from "vitest";
import { createPermissionHandler } from "../../main/permissions.js";

describe("createPermissionHandler", () => {
  it("grants media + denies notifications in production mode", () => {
    const h = createPermissionHandler({ fakeMedia: false });
    expect(h.shouldGrant("media")).toBe(true);
    expect(h.shouldGrant("mediaKeySystem")).toBe(true);
    expect(h.shouldGrant("display-capture")).toBe(true);
    expect(h.shouldGrant("notifications")).toBe(false);
    expect(h.shouldGrant("geolocation")).toBe(false);
  });

  it("grants media and denies notifications when fakeMedia=true (debug)", () => {
    const h = createPermissionHandler({ fakeMedia: true });
    expect(h.shouldGrant("media")).toBe(true);
    expect(h.shouldGrant("notifications")).toBe(false);
  });

  it("uses one handler instance across calls", () => {
    const h = createPermissionHandler({ fakeMedia: true });
    const a = h.shouldGrant("media");
    const b = h.shouldGrant("notifications");
    expect(a).toBe(true);
    expect(b).toBe(false);
  });
});
