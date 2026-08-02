import { randomBytes, randomUUID } from "node:crypto";

import { REFRESH_TOKEN_BYTES } from "../../modules/auth/auth.constants.js";

export const generateRandomToken = (
  bytes: number = REFRESH_TOKEN_BYTES,
): string => randomBytes(bytes).toString("base64url");

export const generateTokenFamilyId = (): string => randomUUID();
