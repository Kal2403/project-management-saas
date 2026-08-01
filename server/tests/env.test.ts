import assert from "node:assert/strict";
import { test } from "node:test";

import { parseEnv } from "../src/config/env.js";

test("environment variables use safe defaults", () => {
  assert.deepEqual(parseEnv({}), {
    NODE_ENV: "development",
    PORT: 4000,
  });
});

test("valid environment variables are parsed and typed", () => {
  assert.deepEqual(
    parseEnv({
      NODE_ENV: "production",
      PORT: "8080",
    }),
    {
      NODE_ENV: "production",
      PORT: 8080,
    },
  );
});

test("invalid ports fail fast", () => {
  for (const port of ["abc", "0", "65536", "1.5"]) {
    assert.throws(() => parseEnv({ PORT: port }), /Invalid environment variables/);
  }
});

test("invalid execution environments fail fast", () => {
  assert.throws(
    () => parseEnv({ NODE_ENV: "staging" }),
    /Invalid environment variables/,
  );
});
