import assert from "node:assert/strict";
import { test } from "node:test";

import {
  hashPassword,
  verifyPassword,
} from "../src/shared/security/password.service.js";

test("password service hashes with Argon2id and verifies safely", async () => {
  const password = "correct horse battery staple";
  const firstHash = await hashPassword(password);
  const secondHash = await hashPassword(password);

  assert.match(firstHash, /^\$argon2id\$/);
  assert.notEqual(firstHash, secondHash);
  assert.equal(await verifyPassword(password, firstHash), true);
  assert.equal(await verifyPassword("incorrect password", firstHash), false);
  assert.equal(await verifyPassword(password, "invalid-hash"), false);
});

test("password service enforces explicit input limits", async () => {
  await assert.rejects(hashPassword("too-short"), /12 and 128/);
  await assert.rejects(hashPassword("x".repeat(129)), /12 and 128/);
});
