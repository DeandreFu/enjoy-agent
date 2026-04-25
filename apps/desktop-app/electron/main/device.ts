import { createRequire } from "node:module";
import { randomUUID } from "node:crypto";

// electron-store is CommonJS — use createRequire for ESM compatibility
const require = createRequire(import.meta.url);
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const Store = require("electron-store") as new (opts: any) => {
  get(key: string): unknown;
  set(key: string, value: unknown): void;
};

const store = new Store({ name: "voiceagent-device" });

let _deviceId: string | null = null;

/**
 * Returns a stable, persistent device ID.
 * Generated once on first run and stored via electron-store.
 */
export function getDeviceId(): string {
  if (_deviceId) return _deviceId;

  const stored = store.get("deviceId") as string | undefined;
  if (stored) {
    _deviceId = stored;
    return _deviceId;
  }

  const newId = randomUUID();
  store.set("deviceId", newId);
  _deviceId = newId;
  return _deviceId;
}
