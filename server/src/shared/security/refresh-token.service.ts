import { env } from "../../config/env.js";
import { MILLISECONDS_PER_DAY } from "../../modules/auth/auth.constants.js";
import { generateRandomToken, generateTokenFamilyId } from "./random-token.service.js";
import { hashToken } from "./token-hash.service.js";

export interface RefreshTokenMaterial {
  expiresAt: Date;
  familyId: string;
  token: string;
  tokenHash: string;
}

export const createRefreshToken = (
  now: Date = new Date(),
  expiresInDays: number = env.REFRESH_TOKEN_EXPIRES_IN_DAYS,
  familyId: string = generateTokenFamilyId(),
): RefreshTokenMaterial => {
  const token = generateRandomToken();

  return {
    expiresAt: new Date(now.getTime() + expiresInDays * MILLISECONDS_PER_DAY),
    familyId,
    token,
    tokenHash: hashToken(token),
  };
};
