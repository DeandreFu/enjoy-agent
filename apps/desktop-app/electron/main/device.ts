import { randomUUID } from "node:crypto";
import Store from "electron-store";

const store = new Store<{ deviceId: string }>({ name: "voiceagent-device" });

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
