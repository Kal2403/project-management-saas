import type { Server } from "node:http";

type Listen = (port: number, callback: () => void) => Server;

type ServerLifecycleOptions = {
  connectDatabase: () => Promise<void>;
  disconnectDatabase: () => Promise<void>;
  listen: Listen;
  port: number;
  shutdownTimeoutMs?: number;
};

const listenForRequests = (listen: Listen, port: number): Promise<Server> =>
  new Promise((resolve, reject) => {
    // The injected listener may invoke its callback before returning the server.
    let server: Server;

    const handleError = (error: Error): void => {
      reject(error);
    };

    // eslint-disable-next-line prefer-const
    server = listen(port, () => {
      server.off("error", handleError);
      resolve(server);
    });

    server.once("error", handleError);
  });

const closeHttpServer = (
  server: Server,
  shutdownTimeoutMs: number,
): Promise<void> =>
  new Promise((resolve, reject) => {
    const timeout = setTimeout(() => {
      server.closeAllConnections();
      reject(new Error("HTTP server shutdown timed out"));
    }, shutdownTimeoutMs);
    timeout.unref();

    server.close((error) => {
      clearTimeout(timeout);

      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });

export const startServer = async ({
  connectDatabase,
  disconnectDatabase,
  listen,
  port,
  shutdownTimeoutMs = 10_000,
}: ServerLifecycleOptions) => {
  await connectDatabase();

  let server: Server;
  try {
    server = await listenForRequests(listen, port);
  } catch (error) {
    await disconnectDatabase();
    throw error;
  }

  let shutdownPromise: Promise<void> | null = null;

  const shutdown = (): Promise<void> => {
    if (!shutdownPromise) {
      shutdownPromise = (async () => {
        let httpError: unknown = null;

        try {
          await closeHttpServer(server, shutdownTimeoutMs);
        } catch (error) {
          httpError = error;
        }

        await disconnectDatabase();

        if (httpError) {
          throw httpError;
        }
      })();
    }

    return shutdownPromise;
  };

  return { server, shutdown };
};
