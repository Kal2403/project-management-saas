import { randomUUID } from "node:crypto";

import { jwtVerify, SignJWT } from "jose";

import { env } from "../../config/env.js";
import {
  ACCESS_TOKEN_ALGORITHM,
  ACCESS_TOKEN_TYPE,
} from "../../modules/auth/auth.constants.js";
import type {
  AccessTokenSubject,
  VerifiedAccessToken,
} from "../../modules/auth/auth-token.types.js";

export interface AccessTokenConfig {
  audience: string;
  expiresIn: string;
  issuer: string;
  secret: string;
}

const defaultConfig: AccessTokenConfig = {
  audience: env.JWT_AUDIENCE,
  expiresIn: env.JWT_ACCESS_EXPIRES_IN,
  issuer: env.JWT_ISSUER,
  secret: env.JWT_ACCESS_SECRET,
};

const createSecretKey = (secret: string): Uint8Array =>
  new TextEncoder().encode(secret);

export const signAccessToken = async (
  subject: AccessTokenSubject,
  config: AccessTokenConfig = defaultConfig,
): Promise<string> =>
  new SignJWT({ tokenType: ACCESS_TOKEN_TYPE })
    .setProtectedHeader({ alg: ACCESS_TOKEN_ALGORITHM, typ: "JWT" })
    .setSubject(subject.userId)
    .setJti(randomUUID())
    .setIssuer(config.issuer)
    .setAudience(config.audience)
    .setIssuedAt()
    .setExpirationTime(config.expiresIn)
    .sign(createSecretKey(config.secret));

export const verifyAccessToken = async (
  token: string,
  config: AccessTokenConfig = defaultConfig,
): Promise<VerifiedAccessToken> => {
  const { payload } = await jwtVerify(token, createSecretKey(config.secret), {
    algorithms: [ACCESS_TOKEN_ALGORITHM],
    audience: config.audience,
    issuer: config.issuer,
    typ: "JWT",
  });

  if (
    payload.tokenType !== ACCESS_TOKEN_TYPE ||
    typeof payload.sub !== "string" ||
    typeof payload.jti !== "string" ||
    typeof payload.iat !== "number" ||
    typeof payload.exp !== "number"
  ) {
    throw new Error("Invalid access token claims");
  }

  return {
    expiresAt: payload.exp,
    issuedAt: payload.iat,
    tokenId: payload.jti,
    userId: payload.sub,
  };
};
