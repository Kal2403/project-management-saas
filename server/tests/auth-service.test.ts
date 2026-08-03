import assert from "node:assert/strict";
import { test } from "node:test";

process.env.MONGODB_URI ??= "mongodb://127.0.0.1:27017/test_database";
process.env.JWT_ACCESS_SECRET ??=
  "dGVzdC1vbmx5LWp3dC1zZWNyZXQtd2l0aC0zMi1ieXRlcw";

const { createAuthService } = await import(
  "../src/modules/auth/auth.service.js"
);
const { UserModel } = await import("../src/modules/users/user.model.js");
const { AppError } = await import("../src/shared/errors/app-error.js");
const { ERROR_CODES } = await import(
  "../src/shared/errors/error-codes.js"
);
import type { AuthServiceDependencies } from "../src/modules/auth/auth.service.js";

const now = new Date("2026-08-03T10:00:00.000Z");
const registerInput = {
  email: "ada@example.com",
  name: "Ada Lovelace",
  password: "correct horse 42",
};
const metadata = { userAgent: "test-agent" };

const createUserDocument = () => {
  const user = new UserModel({
    email: registerInput.email,
    name: registerInput.name,
    passwordHash: "stored-password-hash",
  });
  user.createdAt = now;
  user.updatedAt = now;
  return user;
};

const createDependencies = (
  overrides: Partial<AuthServiceDependencies> = {},
) => {
  const user = createUserDocument();
  const calls: Array<{ operation: string; value?: unknown }> = [];
  const dependencies: AuthServiceDependencies = {
    createRefreshTokenMaterial: () => ({
      expiresAt: new Date("2026-09-02T10:00:00.000Z"),
      familyId: "family-id",
      token: "refresh-token",
      tokenHash: "refresh-token-hash",
    }),
    createSession: async (input) => {
      calls.push({ operation: "createSession", value: input });
      return { id: "session-id" };
    },
    createUser: async (input) => {
      calls.push({ operation: "createUser", value: input });
      return user;
    },
    deleteUser: async (userId) => {
      calls.push({ operation: "deleteUser", value: userId });
      return user;
    },
    emailExists: async () => false,
    findUserWithPassword: async () => user,
    getDummyPasswordHash: async () => "dummy-password-hash",
    hashPassword: async (password) => {
      calls.push({ operation: "hashPassword", value: password });
      return "new-password-hash";
    },
    revokeSession: async (sessionId, reason) => {
      calls.push({ operation: "revokeSession", value: { reason, sessionId } });
      return null;
    },
    signAccessToken: async (userId) => {
      calls.push({ operation: "signAccessToken", value: userId });
      return "access-token";
    },
    updateLastLogin: async (_userId, lastLoginAt) => {
      user.lastLoginAt = lastLoginAt;
      return user;
    },
    verifyPassword: async () => true,
    ...overrides,
  };

  return { calls, dependencies, user };
};

const assertAppError = (
  error: unknown,
  code: string,
  statusCode: number,
): boolean =>
  error instanceof AppError &&
  error.code === code &&
  error.statusCode === statusCode;

test("registration hashes the password and creates a secure session", async () => {
  const { calls, dependencies, user } = createDependencies();
  const result = await createAuthService(dependencies).register(
    registerInput,
    metadata,
    now,
  );

  assert.equal(result.accessToken, "access-token");
  assert.equal(result.refreshToken, "refresh-token");
  assert.equal(result.user.id, user._id.toString());
  assert.equal("passwordHash" in result.user, false);
  assert.ok(
    calls.some(
      ({ operation, value }) =>
        operation === "createSession" &&
        (value as { tokenHash: string }).tokenHash === "refresh-token-hash",
    ),
  );
});

test("registration maps duplicate keys to a controlled conflict", async () => {
  const duplicateError = Object.assign(new Error("duplicate"), { code: 11000 });
  const { dependencies } = createDependencies({
    createUser: async () => {
      throw duplicateError;
    },
  });

  await assert.rejects(
    createAuthService(dependencies).register(registerInput, metadata, now),
    (error) =>
      assertAppError(error, ERROR_CODES.EMAIL_ALREADY_EXISTS, 409),
  );
});

test("registration removes the user when session creation fails", async () => {
  const { calls, dependencies } = createDependencies({
    createSession: async () => {
      throw new Error("session unavailable");
    },
  });

  await assert.rejects(
    createAuthService(dependencies).register(registerInput, metadata, now),
    (error) =>
      assertAppError(error, ERROR_CODES.AUTH_SESSION_CREATION_FAILED, 500),
  );
  assert.ok(calls.some(({ operation }) => operation === "deleteUser"));
});

test("unknown email and wrong password return the same error", async () => {
  let dummyVerificationCalled = false;
  const missing = createDependencies({
    findUserWithPassword: async () => null,
    verifyPassword: async (_password, hash) => {
      dummyVerificationCalled = hash === "dummy-password-hash";
      return false;
    },
  });
  const wrong = createDependencies({ verifyPassword: async () => false });
  const serviceMissing = createAuthService(missing.dependencies);
  const serviceWrong = createAuthService(wrong.dependencies);

  for (const service of [serviceMissing, serviceWrong]) {
    await assert.rejects(
      service.login(
        { email: registerInput.email, password: registerInput.password },
        metadata,
        now,
      ),
      (error) => assertAppError(error, ERROR_CODES.INVALID_CREDENTIALS, 401),
    );
  }

  assert.equal(dummyVerificationCalled, true);
});

test("login creates a session and updates lastLoginAt", async () => {
  const { dependencies } = createDependencies();
  const result = await createAuthService(dependencies).login(
    { email: registerInput.email, password: registerInput.password },
    metadata,
    now,
  );

  assert.deepEqual(result.user.lastLoginAt, now);
  assert.equal(result.accessToken, "access-token");
  assert.equal(result.refreshToken, "refresh-token");
});

test("login revokes a created session when lastLoginAt fails", async () => {
  const { calls, dependencies } = createDependencies({
    updateLastLogin: async () => null,
  });

  await assert.rejects(
    createAuthService(dependencies).login(
      { email: registerInput.email, password: registerInput.password },
      metadata,
      now,
    ),
    (error) =>
      assertAppError(error, ERROR_CODES.AUTH_SESSION_CREATION_FAILED, 500),
  );
  assert.ok(
    calls.some(
      ({ operation, value }) =>
        operation === "revokeSession" &&
        (value as { sessionId: string }).sessionId === "session-id",
    ),
  );
});
