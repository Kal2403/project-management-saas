import type { ErrorCode } from "./error-codes.js";

type AppErrorOptions = {
  code: ErrorCode;
  message: string;
  statusCode: number;
  details?: unknown;
};

export class AppError extends Error {
  readonly code: ErrorCode;
  readonly details: unknown;
  readonly isOperational = true;
  readonly statusCode: number;

  constructor({ code, details = null, message, statusCode }: AppErrorOptions) {
    super(message);

    this.name = "AppError";
    this.code = code;
    this.details = details;
    this.statusCode = statusCode;

    Error.captureStackTrace?.(this, AppError);
  }
}
