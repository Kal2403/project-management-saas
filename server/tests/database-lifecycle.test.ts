import assert from "node:assert/strict";
import { test } from "node:test";

import { createDatabaseLifecycle } from "../src/database/database-lifecycle.js";
import type { DatabaseAdapter } from "../src/database/database.types.js";

const TEST_URI = "mongodb://127.0.0.1:27017/test_database";

const createDeferred = () => {
  let rejectPromise!: (reason?: unknown) => void;
  let resolvePromise!: () => void;
  const promise = new Promise<void>((resolve, reject) => {
    rejectPromise = reject;
    resolvePromise = resolve;
  });

  return { promise, reject: rejectPromise, resolve: resolvePromise };
};

test("concurrent connection attempts share one operation", async () => {
  const deferred = createDeferred();
  let connectCalls = 0;
  let readyState = 0;
  const adapter: DatabaseAdapter = {
    connect: async () => {
      connectCalls += 1;
      readyState = 2;
      await deferred.promise;
      readyState = 1;
    },
    disconnect: async () => {},
    getReadyState: () => readyState,
  };
  const lifecycle = createDatabaseLifecycle({ adapter, uri: TEST_URI });

  const firstConnection = lifecycle.connectDatabase();
  const secondConnection = lifecycle.connectDatabase();
  await Promise.resolve();

  assert.equal(connectCalls, 1);
  deferred.resolve();
  await Promise.all([firstConnection, secondConnection]);
  assert.equal(lifecycle.getDatabaseStatus(), "connected");
});

test("an active connection is reused", async () => {
  let connectCalls = 0;
  const adapter: DatabaseAdapter = {
    connect: async () => {
      connectCalls += 1;
    },
    disconnect: async () => {},
    getReadyState: () => 1,
  };
  const lifecycle = createDatabaseLifecycle({ adapter, uri: TEST_URI });

  await lifecycle.connectDatabase();
  assert.equal(connectCalls, 0);
});

test("a failed connection can be retried", async () => {
  let connectCalls = 0;
  let readyState = 0;
  const adapter: DatabaseAdapter = {
    connect: async () => {
      connectCalls += 1;
      if (connectCalls === 1) {
        throw new Error("Connection failed");
      }
      readyState = 1;
    },
    disconnect: async () => {},
    getReadyState: () => readyState,
  };
  const lifecycle = createDatabaseLifecycle({ adapter, uri: TEST_URI });

  await assert.rejects(lifecycle.connectDatabase(), /Connection failed/);
  await lifecycle.connectDatabase();
  assert.equal(connectCalls, 2);
});

test("concurrent disconnection attempts share one operation", async () => {
  const deferred = createDeferred();
  let disconnectCalls = 0;
  let readyState = 1;
  const adapter: DatabaseAdapter = {
    connect: async () => {},
    disconnect: async () => {
      disconnectCalls += 1;
      readyState = 3;
      await deferred.promise;
      readyState = 0;
    },
    getReadyState: () => readyState,
  };
  const lifecycle = createDatabaseLifecycle({ adapter, uri: TEST_URI });

  const firstDisconnection = lifecycle.disconnectDatabase();
  const secondDisconnection = lifecycle.disconnectDatabase();
  await Promise.resolve();

  assert.equal(disconnectCalls, 1);
  deferred.resolve();
  await Promise.all([firstDisconnection, secondDisconnection]);
  assert.equal(lifecycle.getDatabaseStatus(), "disconnected");
});

test("a disconnected database does not disconnect again", async () => {
  let disconnectCalls = 0;
  const adapter: DatabaseAdapter = {
    connect: async () => {},
    disconnect: async () => {
      disconnectCalls += 1;
    },
    getReadyState: () => 0,
  };
  const lifecycle = createDatabaseLifecycle({ adapter, uri: TEST_URI });

  await lifecycle.disconnectDatabase();
  assert.equal(disconnectCalls, 0);
});
