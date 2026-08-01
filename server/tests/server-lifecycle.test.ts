import assert from "node:assert/strict";
import { EventEmitter } from "node:events";
import type { Server } from "node:http";
import { test } from "node:test";

import { startServer } from "../src/server-lifecycle.js";

type FakeServerOptions = {
  closeError?: Error;
  skipCloseCallback?: boolean;
};

const createFakeServer = ({
  closeError,
  skipCloseCallback = false,
}: FakeServerOptions = {}) => {
  let closeCalls = 0;
  let closeAllConnectionsCalls = 0;
  const server = Object.assign(new EventEmitter(), {
    close: (callback: (error?: Error) => void) => {
      closeCalls += 1;
      if (!skipCloseCallback) {
        queueMicrotask(() => callback(closeError));
      }
      return server;
    },
    closeAllConnections: () => {
      closeAllConnectionsCalls += 1;
    },
  }) as unknown as Server;

  return {
    getCloseAllConnectionsCalls: () => closeAllConnectionsCalls,
    getCloseCalls: () => closeCalls,
    server,
  };
};

test("the HTTP server starts only after the database connects", async () => {
  const events: string[] = [];
  const fakeServer = createFakeServer();

  const lifecycle = await startServer({
    connectDatabase: async () => {
      events.push("database-connected");
    },
    disconnectDatabase: async () => {},
    listen: (_port, callback) => {
      events.push("http-listen");
      queueMicrotask(() => callback());
      return fakeServer.server;
    },
    port: 4000,
  });

  assert.deepEqual(events, ["database-connected", "http-listen"]);
  await lifecycle.shutdown();
});

test("a failed database connection prevents the HTTP server from starting", async () => {
  let listenCalls = 0;

  await assert.rejects(
    startServer({
      connectDatabase: async () => {
        throw new Error("Database unavailable");
      },
      disconnectDatabase: async () => {},
      listen: () => {
        listenCalls += 1;
        return createFakeServer().server;
      },
      port: 4000,
    }),
    /Database unavailable/,
  );

  assert.equal(listenCalls, 0);
});

test("an HTTP startup failure disconnects the database", async () => {
  let disconnectCalls = 0;

  await assert.rejects(
    startServer({
      connectDatabase: async () => {},
      disconnectDatabase: async () => {
        disconnectCalls += 1;
      },
      listen: () => {
        const fakeServer = createFakeServer().server;
        queueMicrotask(() => {
          fakeServer.emit("error", new Error("Address in use"));
        });
        return fakeServer;
      },
      port: 4000,
    }),
    /Address in use/,
  );

  assert.equal(disconnectCalls, 1);
});

test("concurrent shutdown requests close HTTP and MongoDB once", async () => {
  const fakeServer = createFakeServer();
  let disconnectCalls = 0;
  const lifecycle = await startServer({
    connectDatabase: async () => {},
    disconnectDatabase: async () => {
      disconnectCalls += 1;
    },
    listen: (_port, callback) => {
      queueMicrotask(() => callback());
      return fakeServer.server;
    },
    port: 4000,
  });

  await Promise.all([lifecycle.shutdown(), lifecycle.shutdown()]);

  assert.equal(fakeServer.getCloseCalls(), 1);
  assert.equal(disconnectCalls, 1);
});

test("MongoDB disconnects even when closing HTTP fails", async () => {
  const fakeServer = createFakeServer({ closeError: new Error("Close failed") });
  let disconnectCalls = 0;
  const lifecycle = await startServer({
    connectDatabase: async () => {},
    disconnectDatabase: async () => {
      disconnectCalls += 1;
    },
    listen: (_port, callback) => {
      queueMicrotask(() => callback());
      return fakeServer.server;
    },
    port: 4000,
  });

  await assert.rejects(lifecycle.shutdown(), /Close failed/);
  assert.equal(disconnectCalls, 1);
});

test("shutdown timeout closes active connections and disconnects MongoDB", async () => {
  const fakeServer = createFakeServer({ skipCloseCallback: true });
  let disconnectCalls = 0;
  const lifecycle = await startServer({
    connectDatabase: async () => {},
    disconnectDatabase: async () => {
      disconnectCalls += 1;
    },
    listen: (_port, callback) => {
      queueMicrotask(() => callback());
      return fakeServer.server;
    },
    port: 4000,
    shutdownTimeoutMs: 1,
  });

  await assert.rejects(lifecycle.shutdown(), /shutdown timed out/);
  assert.equal(fakeServer.getCloseAllConnectionsCalls(), 1);
  assert.equal(disconnectCalls, 1);
});
