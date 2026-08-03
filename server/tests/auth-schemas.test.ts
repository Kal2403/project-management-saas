import assert from "node:assert/strict";
import { test } from "node:test";

import {
  loginSchema,
  registerSchema,
} from "../src/modules/auth/auth.schemas.js";

const validPassword = "correct horse 42";

test("register schema normalizes valid input", () => {
  assert.deepEqual(
    registerSchema.parse({
      email: "  ADA@EXAMPLE.COM  ",
      name: "  Ada Lovelace  ",
      password: validPassword,
    }),
    {
      email: "ada@example.com",
      name: "Ada Lovelace",
      password: validPassword,
    },
  );
});

test("auth schemas reject invalid, weak, and additional fields", () => {
  assert.equal(
    registerSchema.safeParse({
      email: "invalid",
      name: "A",
      password: "short123",
    }).success,
    false,
  );
  assert.equal(
    loginSchema.safeParse({
      email: "ada@example.com",
      password: validPassword,
      unexpected: true,
    }).success,
    false,
  );
});

test("auth schemas enforce the password service limits", () => {
  for (const password of ["x".repeat(11), "x".repeat(129), "😀".repeat(128)]) {
    assert.equal(
      loginSchema.safeParse({ email: "ada@example.com", password }).success,
      false,
    );
  }
});
