import assert from "node:assert/strict";
import { after, before, beforeEach, test } from "node:test";

import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose, { Types } from "mongoose";

import { RefreshTokenModel } from "../src/modules/auth/refresh-token.model.js";
import {
  createRefreshTokenSession,
  findActiveRefreshTokenByHash,
  findRefreshTokenByHash,
  revokeAllRefreshTokensForUser,
  revokeRefreshToken,
  revokeRefreshTokenFamily,
} from "../src/modules/auth/refresh-token.repository.js";

let mongoServer: MongoMemoryServer | undefined;

before(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await RefreshTokenModel.init();
});

beforeEach(async () => {
  await RefreshTokenModel.deleteMany({});
});

after(async () => {
  if (mongoose.connection.readyState !== 0) {
    await mongoose.disconnect();
  }

  await mongoServer?.stop();
});

const createSession = (overrides: Partial<Parameters<typeof createRefreshTokenSession>[0]> = {}) =>
  createRefreshTokenSession({
    userId: new Types.ObjectId().toString(),
    tokenHash: "a".repeat(64),
    familyId: "family-1",
    expiresAt: new Date(Date.now() + 60_000),
    ...overrides,
  });

test("RefreshToken model declares security and lifecycle indexes", () => {
  const indexes = RefreshTokenModel.schema.indexes();

  assert.ok(indexes.some(([fields, options]) => fields.tokenHash === 1 && options.unique === true));
  assert.ok(indexes.some(([fields, options]) => fields.expiresAt === 1 && options.expireAfterSeconds === 0));
  assert.equal(RefreshTokenModel.schema.path("tokenHash").options.select, false);
  assert.equal(RefreshTokenModel.schema.path("ipHash").options.select, false);
});

test("refresh token sessions store hashes and enforce active expiration", async () => {
  const active = await createSession();
  await createSession({
    tokenHash: "b".repeat(64),
    expiresAt: new Date(Date.now() - 60_000),
  });

  const defaultSelection = await RefreshTokenModel.findById(active._id).exec();
  const found = await findRefreshTokenByHash("a".repeat(64));
  const activeFound = await findActiveRefreshTokenByHash("a".repeat(64));
  const expiredFound = await findActiveRefreshTokenByHash("b".repeat(64));

  assert.equal(defaultSelection?.get("tokenHash"), undefined);
  assert.equal(found?.get("tokenHash"), "a".repeat(64));
  assert.equal(activeFound?._id.toString(), active._id.toString());
  assert.equal(expiredFound, null);
  assert.equal("tokenHash" in active.toJSON(), false);
});

test("MongoDB enforces unique refresh token hashes", async () => {
  await createSession();

  await assert.rejects(
    createSession({ familyId: "family-2" }),
    (error: unknown) =>
      error instanceof Error &&
      "code" in error &&
      (error as Error & { code: number }).code === 11000,
  );
});

test("refresh token revocation supports one token, a family, and a user", async () => {
  const userId = new Types.ObjectId().toString();
  const first = await createSession({ userId });
  await createSession({ userId, tokenHash: "b".repeat(64) });
  await createSession({ userId, tokenHash: "c".repeat(64), familyId: "family-2" });
  const revokedAt = new Date("2026-08-02T10:00:00.000Z");

  const revoked = await revokeRefreshToken(first._id.toString(), {
    reason: "rotated",
    revokedAt,
  });
  const familyCount = await revokeRefreshTokenFamily(
    "family-1",
    "reuse-detected",
    revokedAt,
  );
  const userCount = await revokeAllRefreshTokensForUser(
    userId,
    "logout-all",
    revokedAt,
  );

  assert.deepEqual(revoked?.revokedAt, revokedAt);
  assert.equal(revoked?.revokeReason, "rotated");
  assert.equal(familyCount, 1);
  assert.equal(userCount, 1);
  assert.equal(await findActiveRefreshTokenByHash("c".repeat(64)), null);
});

test("bulk revocation validates the stored reason", async () => {
  await createSession();

  await assert.rejects(
    revokeRefreshTokenFamily("family-1", "x".repeat(101)),
    (error: unknown) =>
      error instanceof Error && error.name === "ValidationError",
  );
});
