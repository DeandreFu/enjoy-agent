export type BridgeCallRequest = {
  type: "bridge:call-request";
  sessionId: string;
  fromUserId: string;
  fromDeviceId?: string;
};

export type BridgeCallAccepted = {
  type: "bridge:call-accepted";
  sessionId: string;
  bridgeRoomName: string;
  token: string;
};

export type BridgeCallRejected = {
  type: "bridge:call-rejected";
  sessionId: string;
};

export type BridgeHangup = {
  type: "bridge:hangup";
  sessionId: string;
};

export type BridgeToolCall = {
  type: "bridge:tool-call";
  callId: string;
  toolName: string;
  params: Record<string, unknown>;
};

export type BridgeToolResult = {
  type: "bridge:tool-result";
  callId: string;
  result: unknown;
  error?: string;
};

export type BridgeMessage =
  | BridgeCallRequest
  | BridgeCallAccepted
  | BridgeCallRejected
  | BridgeHangup
  | BridgeToolCall
  | BridgeToolResult;
