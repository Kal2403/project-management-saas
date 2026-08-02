import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";

import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";

import { UserModel } from "../src/modules/users/user.model.js";
import {
  createUser,
  emailExists,
  findUserByEmail,
  findUserByEmailWithPassword,
  findUserById,
  updateLastLogin,
} from "../src/modules/users/user.repository.js";

let mongoServer: MongoMemoryServer | undefined;

before(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await UserModel.init();
});

beforeEach(async () => {
  await UserModel.deleteMany({});
});

after(async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }

  await mongoServer?.stop();
});

test("User persists normalized data, defaults, and timestamps", async () => {
  const user = await createUser({
    name: "  Ada Lovelace  ",
    email: "  ADA@EXAMPLE.COM  ",
    passwordHash: "hashed-password",
  });

  assert.equal(user.name, "Ada Lovelace");
  assert.equal(user.email, "ada@example.com");
  assert.equal(user.avatarUrl, null);
  assert.equal(user.emailVerified, false);
  assert.equal(user.lastLoginAt, null);
  assert.ok(user.createdAt instanceof Date);
  assert.ok(user.updatedAt instanceof Date);

  const queriedUser = await UserModel.findById(user._id).exec();
  assert.ok(queriedUser);
  assert.equal(queriedUser.get("passwordHash"), undefined);
});

test("MongoDB rejects duplicate normalized email addresses", async () => {
  await createUser({
    name: "Ada Lovelace",
    email: "ada@example.com",
    passwordHash: "first-hash",
  });

  await assert.rejects(
    createUser({
      name: "Augusta Ada King",
      email: " ADA@EXAMPLE.COM ",
      passwordHash: "second-hash",
    }),
    (error: unknown) =>
      error instanceof Error &&
      "code" in error &&
      (error as Error & { code: number }).code === 11000,
  );
});

test("User repository performs persisted lookups and last-login updates", async () => {
  const createdUser = await createUser({
    name: "Grace Hopper",
    email: "grace@example.com",
    passwordHash: "hashed-password",
  });
  const lastLoginAt = new Date("2026-08-01T12:00:00.000Z");

  assert.equal(await emailExists(" GRACE@EXAMPLE.COM "), true);
  assert.equal(await emailExists("missing@example.com"), false);

  const foundById = await findUserById(createdUser._id.toString());
  const foundByEmail = await findUserByEmail(" GRACE@EXAMPLE.COM ");
  const foundWithPassword = await findUserByEmailWithPassword(
    " GRACE@EXAMPLE.COM ",
  );
  const updatedUser = await updateLastLogin(
    createdUser._id.toString(),
    lastLoginAt,
  );

  assert.equal(foundById?._id.toString(), createdUser._id.toString());
  assert.equal(foundByEmail?._id.toString(), createdUser._id.toString());
  assert.equal(foundByEmail?.get("passwordHash"), undefined);
  assert.equal(foundWithPassword?.get("passwordHash"), "hashed-password");
  assert.deepEqual(updatedUser?.lastLoginAt, lastLoginAt);
});
