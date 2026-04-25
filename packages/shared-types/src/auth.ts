export type RoomTokenRequest = {
  roomName: string;
  role: "publisher" | "subscriber" | "agent";
};

export type RoomTokenResponse = {
  token: string;
  url: string;
  roomName: string;
};

export type AuthToken = {
  userId: string;
  email: string;
  iat: number;
  exp: number;
};
