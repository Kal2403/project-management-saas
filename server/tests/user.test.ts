import assert from "node:assert/strict";
import { test } from "node:test";

import { toPublicUser } from "../src/modules/users/user.mapper.js";
import { UserModel } from "../src/modules/users/user.model.js";
import {
  createUserRepository,
  type UserStore,
} from "../src/modules/users/user.repository.js";
import {
  createUserSchema,
  userEmailSchema,
  userNameSchema,
} from "../src/modules/users/user.schemas.js";
import type { CreateUserInput } from "../src/modules/users/user.types.js";

const validUserInput: CreateUserInput = {
  name: "Ada Lovelace",
  email: "ada@example.com",
  passwordHash: "hashed-password",
};

test("User model validates and normalizes a valid document", async () => {
  const user = new UserModel({
    ...validUserInput,
    name: "  Ada Lovelace  ",
    email: "  ADA@EXAMPLE.COM  ",
  });

  await user.validate();

  assert.equal(user.name, "Ada Lovelace");
  assert.equal(user.email, "ada@example.com");
  assert.equal(user.avatarUrl, null);
  assert.equal(user.emailVerified, false);
  assert.equal(user.lastLoginAt, null);
});

test("User model rejects missing required fields", async () => {
  const user = new UserModel({ name: "Ada Lovelace" });

  await assert.rejects(user.validate(), /email.*required|passwordHash.*required/i);
});

test("User model rejects fields outside the schema", () => {
  assert.throws(
    () => new UserModel({ ...validUserInput, unexpected: true }),
    /strict mode/i,
  );
});

test("User model declares its security and persistence options", () => {
  const emailIndex = UserModel.schema
    .indexes()
    .find(([fields]) => fields.email === 1);

  assert.deepEqual(emailIndex, [{ email: 1 }, { unique: true }]);
  assert.equal(UserModel.schema.path("passwordHash").options.select, false);
  assert.ok(UserModel.schema.path("createdAt"));
  assert.ok(UserModel.schema.path("updatedAt"));
  assert.equal(UserModel.schema.get("versionKey"), false);
  assert.equal(UserModel.schema.get("strict"), "throw");
});

test("User schemas normalize valid data and reject invalid data", () => {
  assert.equal(userNameSchema.parse("  Ada Lovelace  "), "Ada Lovelace");
  assert.equal(userEmailSchema.parse("  ADA@EXAMPLE.COM  "), "ada@example.com");
  assert.equal(
    createUserSchema.parse(validUserInput).email,
    validUserInput.email,
  );

  assert.equal(userNameSchema.safeParse("A").success, false);
  assert.equal(userEmailSchema.safeParse("not-an-email").success, false);
  assert.equal(
    createUserSchema.safeParse({ ...validUserInput, unknown: true }).success,
    false,
  );
});

test("User mapper returns only public fields", () => {
  const createdAt = new Date("2026-01-01T00:00:00.000Z");
  const updatedAt = new Date("2026-01-02T00:00:00.000Z");
  const user = new UserModel(validUserInput);
  user.createdAt = createdAt;
  user.updatedAt = updatedAt;

  const publicUser = toPublicUser(user);

  assert.deepEqual(publicUser, {
    id: user._id.toString(),
    name: "Ada Lovelace",
    email: "ada@example.com",
    avatarUrl: null,
    emailVerified: false,
    lastLoginAt: null,
    createdAt,
    updatedAt,
  });
  assert.equal("passwordHash" in publicUser, false);
});

test("User serialization removes the password hash", () => {
  const user = new UserModel(validUserInput);

  assert.equal("passwordHash" in user.toJSON(), false);
  assert.equal("passwordHash" in user.toObject(), false);
});

test("User repository normalizes input and delegates persistence", async () => {
  const user = new UserModel(validUserInput);
  const calls: Array<{ operation: string; value: unknown }> = [];
  const store: UserStore = {
    create: async (input) => {
      calls.push({ operation: "create", value: input });
      return user;
    },
    deleteById: async (id) => {
      calls.push({ operation: "deleteById", value: id });
      return user;
    },
    findById: async (id) => {
      calls.push({ operation: "findById", value: id });
      return user;
    },
    findByEmail: async (email) => {
      calls.push({ operation: "findByEmail", value: email });
      return user;
    },
    findByEmailWithPassword: async (email) => {
      calls.push({ operation: "findByEmailWithPassword", value: email });
      return user;
    },
    existsByEmail: async (email) => {
      calls.push({ operation: "existsByEmail", value: email });
      return true;
    },
    updateLastLogin: async (id, lastLoginAt) => {
      calls.push({ operation: "updateLastLogin", value: { id, lastLoginAt } });
      return user;
    },
  };
  const repository = createUserRepository(store);
  const lastLoginAt = new Date("2026-02-01T00:00:00.000Z");

  assert.equal(
    await repository.createUser({
      ...validUserInput,
      name: "  Ada Lovelace  ",
      email: "  ADA@EXAMPLE.COM  ",
    }),
    user,
  );
  assert.equal(await repository.findUserById("user-id"), user);
  assert.equal(await repository.deleteUserById("user-id"), user);
  assert.equal(await repository.findUserByEmail(" ADA@EXAMPLE.COM "), user);
  assert.equal(
    await repository.findUserByEmailWithPassword(" ADA@EXAMPLE.COM "),
    user,
  );
  assert.equal(await repository.emailExists(" ADA@EXAMPLE.COM "), true);
  assert.equal(
    await repository.updateLastLogin("user-id", lastLoginAt),
    user,
  );

  assert.deepEqual(calls, [
    {
      operation: "create",
      value: { ...validUserInput, email: "ada@example.com" },
    },
    { operation: "findById", value: "user-id" },
    { operation: "deleteById", value: "user-id" },
    { operation: "findByEmail", value: "ada@example.com" },
    { operation: "findByEmailWithPassword", value: "ada@example.com" },
    { operation: "existsByEmail", value: "ada@example.com" },
    {
      operation: "updateLastLogin",
      value: { id: "user-id", lastLoginAt },
    },
  ]);
});
