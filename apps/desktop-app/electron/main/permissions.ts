/**
 * apps/desktop-app/electron/main/permissions.ts
 *
 * Single source of truth for `setPermissionRequestHandler` /
 * `setPermissionCheckHandler` decisions. Production behaviour:
 * grant `media`, `mediaKeySystem`, `display-capture`. Debug path
 * (DEBUG_FAKE_MEDIA=1) shares the same code; only the underlying
 * Chromium fake-UI flag changes the user-visible flow.
 *
 * Spec ref: openspec/changes/ai-debug-harness/specs/ai-debug-e2e-harness/spec.md
 *           §"Permission flow shares production code path".
 */

const PRODUCTION_GRANTS = new Set<string>([
  "media",
  "mediaKeySystem",
  "display-capture",
]);

export type PermissionHandler = {
  shouldGrant(permission: string): boolean;
};

export type PermissionHandlerOpts = {
  /** When true (DEBUG_FAKE_MEDIA=1) "media" is granted unconditionally. */
  fakeMedia: boolean;
};

export function createPermissionHandler(
  opts: PermissionHandlerOpts,
): PermissionHandler {
  return {
    shouldGrant(permission: string): boolean {
      if (opts.fakeMedia && permission === "media") return true;
      return PRODUCTION_GRANTS.has(permission);
    },
  };
}
