import type { Redis } from "ioredis";
import type { DesktopDevice } from "@voiceagent/shared-types";

const DEVICE_TTL_SECONDS = 90;

export async function setDeviceOnline(
  redis: Redis,
  device: DesktopDevice,
): Promise<void> {
  const key = `device:${device.id}`;
  await redis.set(key, JSON.stringify(device), "EX", DEVICE_TTL_SECONDS);
}

export async function getDevice(
  redis: Redis,
  deviceId: string,
): Promise<DesktopDevice | null> {
  const val = await redis.get(`device:${deviceId}`);
  if (!val) return null;
  try {
    return JSON.parse(val) as DesktopDevice;
  } catch {
    return null;
  }
}

export async function getOnlineDevicesByUser(
  redis: Redis,
  userId: string,
): Promise<DesktopDevice[]> {
  const keys = await redis.keys("device:*");
  if (keys.length === 0) return [];

  const values = await redis.mget(...keys);
  const devices: DesktopDevice[] = [];

  for (const val of values) {
    if (!val) continue;
    try {
      const device = JSON.parse(val) as DesktopDevice;
      if (device.userId === userId && device.status === "online") {
        devices.push(device);
      }
    } catch {
      // skip malformed entries
    }
  }

  return devices;
}

export async function removeDevice(
  redis: Redis,
  deviceId: string,
): Promise<void> {
  await redis.del(`device:${deviceId}`);
}

export async function setBridgeSession(
  redis: Redis,
  sessionId: string,
  data: Record<string, unknown>,
): Promise<void> {
  await redis.set(`bridge:${sessionId}`, JSON.stringify(data), "EX", 300);
}

export async function removeBridgeSession(
  redis: Redis,
  sessionId: string,
): Promise<void> {
  await redis.del(`bridge:${sessionId}`);
}
