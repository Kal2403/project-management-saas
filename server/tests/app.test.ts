import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";

import type { Server } from "node:http";

process.env.MONGODB_URI ??= "mongodb://127.0.0.1:27017/test_database";
process.env.JWT_ACCESS_SECRET ??=
  "dGVzdC1vbmx5LWp3dC1zZWNyZXQtd2l0aC0zMi1ieXRlcw";

const { createApp } = await import("../src/app.js");

const app = createApp({ getDatabaseStatus: () => "connected" });

let baseUrl = "";
let server: Server;

before(async () => {
  await new Promise<void>((resolve, reject) => {
    server = app.listen(0, "127.0.0.1", (error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });

  const address = server.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    server.close((error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve();
    });
  });
});

test("GET /api/v1/health returns the standard success response", async () => {
  const response = await fetch(`${baseUrl}/api/v1/health`);
  const body = (await response.json()) as {
    success: boolean;
    data: Record<string, unknown>;
  };

  assert.equal(response.status, 200);
  assert.equal(body.success, true);
  assert.equal(body.data.status, "ok");
  assert.equal(body.data.database, "connected");
  assert.equal(typeof body.data.timestamp, "string");
  assert.equal(typeof body.data.uptime, "number");
  assert.equal("environment" in body.data, false);
});

test("health returns 503 while MongoDB is unavailable", async () => {
  const degradedApp = createApp({ getDatabaseStatus: () => "disconnected" });
  const degradedServer = await new Promise<Server>((resolve, reject) => {
    const instance = degradedApp.listen(0, "127.0.0.1", (error) => {
      if (error) {
        reject(error);
        return;
      }

      resolve(instance);
    });
  });

  try {
    const address = degradedServer.address() as AddressInfo;
    const response = await fetch(
      `http://127.0.0.1:${address.port}/api/v1/health`,
    );
    const body = (await response.json()) as {
      success: boolean;
      data: Record<string, unknown>;
    };

    assert.equal(response.status, 503);
    assert.equal(body.success, true);
    assert.equal(body.data.status, "degraded");
    assert.equal(body.data.database, "disconnected");
    assert.equal(JSON.stringify(body).includes("mongodb://"), false);
  } finally {
    await new Promise<void>((resolve, reject) => {
      degradedServer.close((error) => {
        if (error) {
          reject(error);
          return;
        }

        resolve();
      });
    });
  }
});

test("unknown routes return a standard 404 response", async () => {
  const response = await fetch(`${baseUrl}/api/v1/unknown`);
  const body = (await response.json()) as {
    success: boolean;
    error: { code: string; details: unknown };
  };

  assert.equal(response.status, 404);
  assert.equal(body.success, false);
  assert.equal(body.error.code, "ROUTE_NOT_FOUND");
  assert.equal(body.error.details, null);
});

test("malformed JSON returns a validation error", async () => {
  const response = await fetch(`${baseUrl}/api/v1/unknown`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: "{",
  });
  const body = (await response.json()) as {
    error: { code: string };
  };

  assert.equal(response.status, 400);
  assert.equal(body.error.code, "VALIDATION_ERROR");
});

test("oversized JSON returns a payload-too-large error", async () => {
  const response = await fetch(`${baseUrl}/api/v1/unknown`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ data: "x".repeat(110 * 1024) }),
  });
  const body = (await response.json()) as {
    error: { code: string };
  };

  assert.equal(response.status, 413);
  assert.equal(body.error.code, "PAYLOAD_TOO_LARGE");
});
