export const DATABASE_STATUSES = {
  CONNECTED: "connected",
  CONNECTING: "connecting",
  DISCONNECTED: "disconnected",
  DISCONNECTING: "disconnecting",
} as const;

export type DatabaseStatus =
  (typeof DATABASE_STATUSES)[keyof typeof DATABASE_STATUSES];

export type DatabaseAdapter = {
  connect: (
    uri: string,
    options: { serverSelectionTimeoutMS: number },
  ) => Promise<void>;
  disconnect: () => Promise<void>;
  getReadyState: () => number;
};
