import type { RequestHandler } from "express";
import type { z } from "zod";

import { env } from "../../config/env.js";
import { AppError } from "../../shared/errors/app-error.js";
import { ERROR_CODES } from "../../shared/errors/error-codes.js";
import { createSuccessResponse } from "../../shared/http/api-response.js";
import { createRefreshTokenCookieOptions } from "./refresh-token-cookie.js";
import { authService } from "./auth.service.js";
import { loginSchema, registerSchema } from "./auth.schemas.js";
import type { AuthRequestMetadata, AuthResult } from "./auth.types.js";

type AuthAction<T> = (
  input: T,
  metadata: AuthRequestMetadata,
) => Promise<AuthResult>;

export interface AuthControllerDependencies {
  login: AuthAction<z.infer<typeof loginSchema>>;
  register: AuthAction<z.infer<typeof registerSchema>>;
}

const parseBody = <T>(schema: z.ZodType<T>, body: unknown): T => {
  const result = schema.safeParse(body);

  if (!result.success) {
    throw new AppError({
      code: ERROR_CODES.VALIDATION_ERROR,
      details: result.error.issues.map((issue) => ({
        field: issue.path.join("."),
        message: issue.message,
      })),
      message: "Request validation failed",
      statusCode: 400,
    });
  }

  return result.data;
};

const createHandler = <T>(
  schema: z.ZodType<T>,
  action: AuthAction<T>,
  statusCode: number,
): RequestHandler =>
  async (request, response) => {
    const input = parseBody(schema, request.body);
    const result = await action(input, {
      userAgent: request.get("user-agent") ?? null,
    });

    response.cookie(
      env.COOKIE_NAME,
      result.refreshToken,
      createRefreshTokenCookieOptions(),
    );
    response.status(statusCode).json(
      createSuccessResponse({
        accessToken: result.accessToken,
        user: result.user,
      }),
    );
  };

export const createAuthController = (
  dependencies: AuthControllerDependencies = authService,
) => ({
  login: createHandler(loginSchema, dependencies.login, 200),
  register: createHandler(registerSchema, dependencies.register, 201),
});

export const authController = createAuthController();
