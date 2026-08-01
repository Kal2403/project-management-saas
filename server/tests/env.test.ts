import assert from "node:assert/strict";
import { test } from "node:test";

const TEST_MONGODB_URI = "mongodb://127.0.0.1:27017/test_database";

process.env.MONGODB_URI ??= TEST_MONGODB_URI;

const { parseEnv } = await import("../src/config/env.js");

test("environment variables use safe defaults", () => {
  assert.deepEqual(parseEnv({ MONGODB_URI: TEST_MONGODB_URI }), {
    MONGODB_URI: TEST_MONGODB_URI,
    NODE_ENV: "development",
    PORT: 4000,
  });
});

test("valid environment variables are parsed and typed", () => {
  assert.deepEqual(
    parseEnv({
      MONGODB_URI: TEST_MONGODB_URI,
      NODE_ENV: "production",
      PORT: "8080",
    }),
    {
      MONGODB_URI: TEST_MONGODB_URI,
      NODE_ENV: "production",
      PORT: 8080,
    },
  );
});

test("invalid ports fail fast", () => {
  for (const port of ["abc", "0", "65536", "1.5"]) {
    assert.throws(
      () => parseEnv({ MONGODB_URI: TEST_MONGODB_URI, PORT: port }),
      /Invalid environment variables/,
    );
  }
});

test("invalid execution environments fail fast", () => {
  assert.throws(
    () =>
      parseEnv({ MONGODB_URI: TEST_MONGODB_URI, NODE_ENV: "staging" }),
    /Invalid environment variables/,
  );
});

test("MongoDB URI is required and must use a supported protocol", () => {
  assert.throws(() => parseEnv({}), /Invalid environment variables/);
  assert.throws(
    () => parseEnv({ MONGODB_URI: "https://example.com/database" }),
    /Invalid environment variables/,
  );
});
