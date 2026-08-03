import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { after, before, beforeEach, test } from "node:test";

import { MongoMemoryReplSet } from "mongodb-memory-server";
import mongoose from "mongoose";

process.env.MONGODB_URI ??= "mongodb://127.0.0.1:27017/test_database";
process.env.JWT_ACCESS_SECRET ??=
  "dGVzdC1vbmx5LWp3dC1zZWNyZXQtd2l0aC0zMi1ieXRlcw";

const { app } = await import("../src/app.js");
const { env } = await import("../src/config/env.js");
const { RefreshTokenModel } = await import(
  "../src/modules/auth/refresh-token.model.js"
);
const { authServiceDependencies, createAuthService } = await import(
  "../src/modules/auth/auth.service.js"
);
const { UserModel } = await import("../src/modules/users/user.model.js");
const { verifyAccessToken } = await import(
  "../src/shared/security/access-token.service.js"
);
const { verifyPassword } = await import(
  "../src/shared/security/password.service.js"
);
const { hashToken } = await import(
  "../src/shared/security/token-hash.service.js"
);

let mongoServer: MongoMemoryReplSet | undefined;
let baseUrl = "";
let httpServer: ReturnType<typeof app.listen>;

before(async () => {
  mongoServer = await MongoMemoryReplSet.create({ replSet: { count: 1 } });
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([UserModel.init(), RefreshTokenModel.init()]);

  httpServer = app.listen(0);
  await new Promise<void>((resolve) => httpServer.once("listening", resolve));
  const address = httpServer.address() as AddressInfo;
  baseUrl = `http://127.0.0.1:${address.port}`;
});

beforeEach(async () => {
  await Promise.all([UserModel.deleteMany({}), RefreshTokenModel.deleteMany({})]);
});

after(async () => {
  await new Promise<void>((resolve, reject) => {
    httpServer.close((error) => (error ? reject(error) : resolve()));
  });
  await mongoose.disconnect();
  await mongoServer?.stop();
});

const postAuth = (
  path: "login" | "register",
  body: unknown,
  userAgent = "integration-test-agent",
) =>
  fetch(`${baseUrl}/api/v1/auth/${path}`, {
    body: JSON.stringify(body),
    headers: {
      "content-type": "application/json",
      "user-agent": userAgent,
    },
    method: "POST",
  });

const validRegistration = {
  email: "ada@example.com",
  name: "Ada Lovelace",
  password: "correct horse 42",
};
const metadata = { userAgent: "integration-test-agent" };

test("register persists protected credentials and returns a secure session", async () => {
  const response = await postAuth("register", {
    ...validRegistration,
    email: "  ADA@EXAMPLE.COM  ",
    name: "  Ada Lovelace  ",
  });
  const payload = (await response.json()) as {
    success: boolean;
    data: {
      accessToken: string;
      user: { email: string; id: string };
    };
  };
  const cookie = response.headers.get("set-cookie") ?? "";
  const refreshToken = cookie.match(
    new RegExp(`${env.COOKIE_NAME}=([^;]+)`),
  )?.[1];

  assert.equal(response.status, 201);
  assert.equal(payload.success, true);
  assert.equal(payload.data.user.email, "ada@example.com");
  assert.equal("refreshToken" in payload.data, false);
  assert.match(cookie, /HttpOnly/i);
  assert.match(cookie, /Path=\/api\/v1\/auth/i);
  assert.match(cookie, /SameSite=Lax/i);
  assert.match(cookie, /Max-Age=/i);
  assert.ok(refreshToken);

  const accessClaims = await verifyAccessToken(payload.data.accessToken);
  const user = await UserModel.findById(payload.data.user.id)
    .select("+passwordHash")
    .exec();
  const session = await RefreshTokenModel.findOne({
    tokenHash: hashToken(refreshToken),
  })
    .select("+tokenHash")
    .exec();

  assert.equal(accessClaims.userId, payload.data.user.id);
  assert.ok(user);
  assert.match(user.passwordHash, /^\$argon2id\$/);
  assert.equal(
    await verifyPassword(validRegistration.password, user.passwordHash),
    true,
  );
  assert.ok(session);
  assert.equal(session.tokenHash, hashToken(refreshToken));
  assert.equal(JSON.stringify(payload).includes(user.passwordHash), false);
});

test("duplicate and concurrent registrations return a controlled conflict", async () => {
  const first = await postAuth("register", validRegistration);
  const duplicate = await postAuth("register", {
    ...validRegistration,
    email: " ADA@EXAMPLE.COM ",
  });
  const duplicatePayload = (await duplicate.json()) as {
    error: { code: string };
  };

  assert.equal(first.status, 201);
  assert.equal(duplicate.status, 409);
  assert.equal(duplicatePayload.error.code, "EMAIL_ALREADY_EXISTS");

  await Promise.all([UserModel.deleteMany({}), RefreshTokenModel.deleteMany({})]);
  const concurrent = await Promise.all([
    postAuth("register", validRegistration),
    postAuth("register", validRegistration),
  ]);

  assert.deepEqual(
    concurrent.map(({ status }) => status).sort(),
    [201, 409],
  );
  assert.equal(await UserModel.countDocuments(), 1);
  assert.equal(await RefreshTokenModel.countDocuments(), 1);
});

test("login returns identical errors for unknown email and wrong password", async () => {
  await postAuth("register", validRegistration);

  const [missing, wrong] = await Promise.all([
    postAuth("login", {
      email: "missing@example.com",
      password: validRegistration.password,
    }),
    postAuth("login", {
      email: validRegistration.email,
      password: "incorrect password 42",
    }),
  ]);
  const missingPayload = await missing.json();
  const wrongPayload = await wrong.json();

  assert.equal(missing.status, 401);
  assert.equal(wrong.status, 401);
  assert.deepEqual(missingPayload, wrongPayload);
  assert.equal(await RefreshTokenModel.countDocuments(), 1);
});

test("login creates a new session and updates lastLoginAt", async () => {
  await postAuth("register", validRegistration);
  const beforeLogin = new Date();
  const response = await postAuth("login", {
    email: " ADA@EXAMPLE.COM ",
    password: validRegistration.password,
  });
  const payload = (await response.json()) as {
    data: { accessToken: string; user: { lastLoginAt: string } };
  };
  const cookie = response.headers.get("set-cookie") ?? "";

  assert.equal(response.status, 200);
  assert.ok(payload.data.accessToken);
  assert.match(cookie, /HttpOnly/i);
  assert.ok(new Date(payload.data.user.lastLoginAt) >= beforeLogin);
  assert.equal(await RefreshTokenModel.countDocuments(), 2);
});

test("auth endpoints reject invalid bodies without echoing passwords", async () => {
  const password = "secret42";
  const response = await postAuth("register", {
    email: "invalid",
    name: "A",
    password,
    unexpected: true,
  });
  const payload = await response.json();
  const serialized = JSON.stringify(payload);

  assert.equal(response.status, 400);
  assert.match(serialized, /VALIDATION_ERROR/);
  assert.equal(serialized.includes(password), false);
  assert.equal(await UserModel.countDocuments(), 0);
});

test("session metadata truncates user-agent and never stores an IP hash", async () => {
  await postAuth("register", validRegistration, "x".repeat(600));
  const session = await RefreshTokenModel.findOne({}).select("+ipHash").exec();

  assert.equal(session?.userAgent?.length, 500);
  assert.equal(session?.ipHash, null);
});

test("registration transaction rolls back both user and session on failure", async () => {
  const service = createAuthService({
    ...authServiceDependencies,
    createSession: async (input, session) => {
      await authServiceDependencies.createSession(input, session);
      throw new Error("simulated failure after session write");
    },
  });

  await assert.rejects(
    service.register(validRegistration, metadata, new Date()),
  );
  assert.equal(await UserModel.countDocuments(), 0);
  assert.equal(await RefreshTokenModel.countDocuments(), 0);
});

test("login transaction rolls back session and lastLoginAt on failure", async () => {
  await postAuth("register", validRegistration);
  await RefreshTokenModel.deleteMany({});

  const service = createAuthService({
    ...authServiceDependencies,
    updateLastLogin: async (userId, date, session) => {
      await authServiceDependencies.updateLastLogin(userId, date, session);
      throw new Error("simulated failure after last-login write");
    },
  });

  await assert.rejects(
    service.login(
      { email: validRegistration.email, password: validRegistration.password },
      metadata,
      new Date(),
    ),
  );

  const user = await UserModel.findOne({ email: validRegistration.email });
  assert.equal(user?.lastLoginAt, null);
  assert.equal(await RefreshTokenModel.countDocuments(), 0);
});
