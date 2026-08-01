import type { ErrorRequestHandler } from "express";

import { env } from "../config/env.js";
import { AppError } from "../shared/errors/app-error.js";
import { ERROR_CODES } from "../shared/errors/error-codes.js";
import { createErrorResponse } from "../shared/http/api-response.js";

const isInvalidJsonError = (
  error: unknown,
): error is SyntaxError & { status: number; type: string } =>
  error instanceof SyntaxError &&
  "status" in error &&
  error.status === 400 &&
  "type" in error &&
  error.type === "entity.parse.failed";

const isPayloadTooLargeError = (
  error: unknown,
): error is Error & { status: number; type: string } =>
  error instanceof Error &&
  "status" in error &&
  error.status === 413 &&
  "type" in error &&
  error.type === "entity.too.large";

export const errorHandlerMiddleware: ErrorRequestHandler = (
  error: unknown,
  _request,
  response,
  next,
) => {
  if (response.headersSent) {
    next(error);
    return;
  }

  if (isInvalidJsonError(error)) {
    response
      .status(400)
      .json(
        createErrorResponse(
          ERROR_CODES.VALIDATION_ERROR,
          "Invalid JSON payload",
        ),
      );
    return;
  }

  if (isPayloadTooLargeError(error)) {
    response
      .status(413)
      .json(
        createErrorResponse(
          ERROR_CODES.PAYLOAD_TOO_LARGE,
          "Request payload is too large",
        ),
      );
    return;
  }

  if (error instanceof AppError) {
    response
      .status(error.statusCode)
      .json(createErrorResponse(error.code, error.message, error.details));
    return;
  }

  if (env.NODE_ENV === "production") {
    const safeDiagnostics =
      error instanceof Error
        ? {
            name: error.name,
            stackFrames: error.stack?.split("\n").slice(1).join("\n") ?? null,
          }
        : { name: "UnknownError", stackFrames: null };

    console.error("Unexpected application error", safeDiagnostics);
  } else {
    console.error("Unexpected application error", error);
  }

  const details =
    env.NODE_ENV === "production"
      ? null
      : {
          message: error instanceof Error ? error.message : String(error),
        };

  response
    .status(500)
    .json(
      createErrorResponse(
        ERROR_CODES.INTERNAL_SERVER_ERROR,
        "An unexpected error occurred",
        details,
      ),
    );
};
