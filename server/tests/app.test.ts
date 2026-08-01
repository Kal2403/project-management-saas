import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, test } from "node:test";

import type { Server } from "node:http";

process.env.MONGODB_URI ??= "mongodb://127.0.0.1:27017/test_database";

const { app } = await import("../src/app.js");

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
  assert.equal(typeof body.data.timestamp, "string");
  assert.equal(typeof body.data.uptime, "number");
  assert.equal("environment" in body.data, false);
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
