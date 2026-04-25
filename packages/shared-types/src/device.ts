export type DesktopCapability =
  | "file_read"
  | "file_write"
  | "workspace_search"
  | "run_llm";

export type DeviceStatus = "online" | "offline" | "busy";

export type DesktopDevice = {
  id: string;
  userId: string;
  hostname: string;
  platform: "darwin" | "win32" | "linux";
  capabilities: DesktopCapability[];
  lastSeen: string;
  status: DeviceStatus;
  createdAt: string;
};
