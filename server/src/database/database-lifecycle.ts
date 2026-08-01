import {
  DATABASE_STATUSES,
  type DatabaseAdapter,
  type DatabaseStatus,
} from "./database.types.js";

type DatabaseLifecycleOptions = {
  adapter: DatabaseAdapter;
  serverSelectionTimeoutMs?: number;
  uri: string;
};

export const mapReadyStateToStatus = (readyState: number): DatabaseStatus => {
  switch (readyState) {
    case 1:
      return DATABASE_STATUSES.CONNECTED;
    case 2:
      return DATABASE_STATUSES.CONNECTING;
    case 3:
      return DATABASE_STATUSES.DISCONNECTING;
    default:
      return DATABASE_STATUSES.DISCONNECTED;
  }
};

export const createDatabaseLifecycle = ({
  adapter,
  serverSelectionTimeoutMs = 10_000,
  uri,
}: DatabaseLifecycleOptions) => {
  let connectPromise: Promise<void> | null = null;
  let disconnectPromise: Promise<void> | null = null;

  const connectDatabase = async (): Promise<void> => {
    if (disconnectPromise) {
      await disconnectPromise;
    }

    if (mapReadyStateToStatus(adapter.getReadyState()) === DATABASE_STATUSES.CONNECTED) {
      return;
    }

    if (!connectPromise) {
      connectPromise = adapter
        .connect(uri, { serverSelectionTimeoutMS: serverSelectionTimeoutMs })
        .finally(() => {
          connectPromise = null;
        });
    }

    await connectPromise;
  };

  const disconnectDatabase = async (): Promise<void> => {
    if (connectPromise) {
      try {
        await connectPromise;
      } catch {
        // A failed connection leaves nothing active to disconnect.
      }
    }

    if (
      mapReadyStateToStatus(adapter.getReadyState()) ===
      DATABASE_STATUSES.DISCONNECTED
    ) {
      return;
    }

    if (!disconnectPromise) {
      disconnectPromise = adapter.disconnect().finally(() => {
        disconnectPromise = null;
      });
    }

    await disconnectPromise;
  };

  const getDatabaseStatus = (): DatabaseStatus =>
    mapReadyStateToStatus(adapter.getReadyState());

  return {
    connectDatabase,
    disconnectDatabase,
    getDatabaseStatus,
  };
};
