import assert from "node:assert/strict";
import { test } from "node:test";

const TEST_MONGODB_URI = "mongodb://127.0.0.1:27017/test_database";
const TEST_JWT_SECRET = "dGVzdC1vbmx5LWp3dC1zZWNyZXQtd2l0aC0zMi1ieXRlcw";

process.env.MONGODB_URI ??= TEST_MONGODB_URI;
process.env.JWT_ACCESS_SECRET ??= TEST_JWT_SECRET;

const { parseEnv } = await import("../src/config/env.js");

test("environment variables use safe defaults", () => {
  assert.deepEqual(parseEnv({ MONGODB_URI: TEST_MONGODB_URI, JWT_ACCESS_SECRET: TEST_JWT_SECRET }), {
    COOKIE_NAME: "refresh_token",
    COOKIE_SAME_SITE: "lax",
    COOKIE_SECURE: false,
    JWT_ACCESS_EXPIRES_IN: "15m",
    JWT_ACCESS_SECRET: TEST_JWT_SECRET,
    JWT_AUDIENCE: "project-management-saas-client",
    JWT_ISSUER: "project-management-saas",
    MONGODB_URI: TEST_MONGODB_URI,
    NODE_ENV: "development",
    PORT: 4000,
    REFRESH_TOKEN_EXPIRES_IN_DAYS: 30,
  });
});

test("valid environment variables are parsed and typed", () => {
  assert.deepEqual(
    parseEnv({
      MONGODB_URI: TEST_MONGODB_URI,
      JWT_ACCESS_SECRET: TEST_JWT_SECRET,
      NODE_ENV: "production",
      PORT: "8080",
      COOKIE_SECURE: "true",
      COOKIE_SAME_SITE: "none",
      JWT_ACCESS_EXPIRES_IN: "30m",
      REFRESH_TOKEN_EXPIRES_IN_DAYS: "14",
    }),
    {
      COOKIE_NAME: "refresh_token",
      COOKIE_SAME_SITE: "none",
      COOKIE_SECURE: true,
      JWT_ACCESS_EXPIRES_IN: "30m",
      JWT_ACCESS_SECRET: TEST_JWT_SECRET,
      JWT_AUDIENCE: "project-management-saas-client",
      JWT_ISSUER: "project-management-saas",
      MONGODB_URI: TEST_MONGODB_URI,
      NODE_ENV: "production",
      PORT: 8080,
      REFRESH_TOKEN_EXPIRES_IN_DAYS: 14,
    },
  );
});

test("invalid ports fail fast", () => {
  for (const port of ["abc", "0", "65536", "1.5"]) {
    assert.throws(
      () => parseEnv({ MONGODB_URI: TEST_MONGODB_URI, JWT_ACCESS_SECRET: TEST_JWT_SECRET, PORT: port }),
      /Invalid environment variables/,
    );
  }
});

test("invalid execution environments fail fast", () => {
  assert.throws(
    () =>
      parseEnv({ MONGODB_URI: TEST_MONGODB_URI, JWT_ACCESS_SECRET: TEST_JWT_SECRET, NODE_ENV: "staging" }),
    /Invalid environment variables/,
  );
});

test("MongoDB URI is required and must use a supported protocol", () => {
  assert.throws(() => parseEnv({}), /Invalid environment variables/);
  assert.throws(
    () => parseEnv({ MONGODB_URI: "https://example.com/database", JWT_ACCESS_SECRET: TEST_JWT_SECRET }),
    /Invalid environment variables/,
  );
});

test("authentication secrets and durations fail fast when invalid", () => {
  assert.throws(
    () => parseEnv({ MONGODB_URI: TEST_MONGODB_URI, JWT_ACCESS_SECRET: "too-short" }),
    /Invalid environment variables/,
  );
  assert.throws(
    () => parseEnv({ MONGODB_URI: TEST_MONGODB_URI, JWT_ACCESS_SECRET: TEST_JWT_SECRET, JWT_ACCESS_EXPIRES_IN: "15 days" }),
    /Invalid environment variables/,
  );
  assert.throws(
    () => parseEnv({ MONGODB_URI: TEST_MONGODB_URI, JWT_ACCESS_SECRET: TEST_JWT_SECRET, REFRESH_TOKEN_EXPIRES_IN_DAYS: "91" }),
    /Invalid environment variables/,
  );
  assert.throws(
    () => parseEnv({ MONGODB_URI: TEST_MONGODB_URI, JWT_ACCESS_SECRET: TEST_JWT_SECRET, JWT_ACCESS_EXPIRES_IN: "61m" }),
    /Invalid environment variables/,
  );
  assert.throws(
    () => parseEnv({ MONGODB_URI: TEST_MONGODB_URI, JWT_ACCESS_SECRET: TEST_JWT_SECRET, NODE_ENV: "production", COOKIE_SECURE: "false" }),
    /Invalid environment variables/,
  );
  assert.throws(
    () => parseEnv({ MONGODB_URI: TEST_MONGODB_URI, JWT_ACCESS_SECRET: TEST_JWT_SECRET, COOKIE_SAME_SITE: "none", COOKIE_SECURE: "false" }),
    /Invalid environment variables/,
  );
});
