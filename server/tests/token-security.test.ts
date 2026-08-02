import assert from "node:assert/strict";
import { test } from "node:test";

import { SignJWT } from "jose";

process.env.MONGODB_URI ??= "mongodb://127.0.0.1:27017/test_database";
process.env.JWT_ACCESS_SECRET ??=
  "dGVzdC1vbmx5LWp3dC1zZWNyZXQtd2l0aC0zMi1ieXRlcw";

const { signAccessToken, verifyAccessToken } = await import(
  "../src/shared/security/access-token.service.js"
);
const { createRefreshToken } = await import(
  "../src/shared/security/refresh-token.service.js"
);
const {
  createRefreshTokenClearCookieOptions,
  createRefreshTokenCookieOptions,
} = await import("../src/modules/auth/refresh-token-cookie.js");
const { hashToken } = await import(
  "../src/shared/security/token-hash.service.js"
);

const accessTokenConfig = {
  audience: "test-client",
  expiresIn: "5m",
  issuer: "test-api",
  secret: "another-test-secret-with-32-characters",
};

test("access token round-trip validates immutable claims", async () => {
  const token = await signAccessToken({ userId: "user-123" }, accessTokenConfig);
  const payload = await verifyAccessToken(token, accessTokenConfig);

  assert.equal(payload.userId, "user-123");
  assert.ok(payload.tokenId.length > 0);
  assert.ok(payload.expiresAt > payload.issuedAt);
});

test("access token rejects wrong secrets, issuer, and audience", async () => {
  const token = await signAccessToken({ userId: "user-123" }, accessTokenConfig);

  await assert.rejects(
    verifyAccessToken(token, {
      ...accessTokenConfig,
      secret: "wrong-secret-that-is-still-long-enough",
    }),
  );
  await assert.rejects(
    verifyAccessToken(token, { ...accessTokenConfig, issuer: "wrong-api" }),
  );
  await assert.rejects(
    verifyAccessToken(token, {
      ...accessTokenConfig,
      audience: "wrong-client",
    }),
  );
});

test("access token rejects expired tokens", async () => {
  const token = await signAccessToken(
    { userId: "user-123" },
    { ...accessTokenConfig, expiresIn: "-1s" },
  );

  await assert.rejects(verifyAccessToken(token, accessTokenConfig));
});

test("access token rejects malformed and incorrect token types", async () => {
  await assert.rejects(
    verifyAccessToken("not-a-jwt", accessTokenConfig),
  );

  const wrongTypeToken = await new SignJWT({ tokenType: "refresh" })
    .setProtectedHeader({ alg: "HS256", typ: "JWT" })
    .setSubject("user-123")
    .setJti("token-id")
    .setIssuer(accessTokenConfig.issuer)
    .setAudience(accessTokenConfig.audience)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(new TextEncoder().encode(accessTokenConfig.secret));

  await assert.rejects(
    verifyAccessToken(wrongTypeToken, accessTokenConfig),
    /Invalid access token claims/,
  );
});

test("refresh token material is random, hashed, and expires predictably", () => {
  const now = new Date("2026-08-02T00:00:00.000Z");
  const first = createRefreshToken(now, 30);
  const second = createRefreshToken(now, 30);

  assert.notEqual(first.token, second.token);
  assert.notEqual(first.familyId, second.familyId);
  assert.equal(first.tokenHash, hashToken(first.token));
  assert.equal(first.tokenHash.length, 64);
  assert.equal(first.expiresAt.toISOString(), "2026-09-01T00:00:00.000Z");
});

test("rotated refresh token material preserves its token family", () => {
  const now = new Date("2026-08-02T00:00:00.000Z");
  const initial = createRefreshToken(now, 30);
  const rotated = createRefreshToken(now, 30, initial.familyId);

  assert.notEqual(rotated.token, initial.token);
  assert.equal(rotated.familyId, initial.familyId);
});

test("refresh token cookie options are secure and consistent when cleared", () => {
  const config = { expiresInDays: 30, sameSite: "none" as const, secure: true };
  const options = createRefreshTokenCookieOptions(config);
  const clearOptions = createRefreshTokenClearCookieOptions(config);

  assert.deepEqual(options, {
    httpOnly: true,
    maxAge: 2_592_000_000,
    path: "/api/v1/auth",
    sameSite: "none",
    secure: true,
  });
  assert.deepEqual(clearOptions, {
    httpOnly: true,
    path: "/api/v1/auth",
    sameSite: "none",
    secure: true,
  });
});
