import type { CookieOptions } from "express";

import { env } from "../../config/env.js";
import { MILLISECONDS_PER_DAY } from "./auth.constants.js";

export interface RefreshTokenCookieConfig {
  expiresInDays: number;
  secure: boolean;
}

const defaultConfig: RefreshTokenCookieConfig = {
  expiresInDays: env.REFRESH_TOKEN_EXPIRES_IN_DAYS,
  secure: env.COOKIE_SECURE,
};

export const createRefreshTokenCookieOptions = (
  config: RefreshTokenCookieConfig = defaultConfig,
): CookieOptions => ({
  httpOnly: true,
  maxAge: config.expiresInDays * MILLISECONDS_PER_DAY,
  path: "/api/v1/auth",
  sameSite: "lax",
  secure: config.secure,
});

export const createRefreshTokenClearCookieOptions = (
  config: RefreshTokenCookieConfig = defaultConfig,
): CookieOptions => {
  const options = createRefreshTokenCookieOptions(config);
  Reflect.deleteProperty(options, "maxAge");

  return options;
};
