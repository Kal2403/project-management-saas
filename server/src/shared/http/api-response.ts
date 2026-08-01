import type { ErrorCode } from "../errors/error-codes.js";

export type ApiSuccessResponse<T> = {
  success: true;
  data: T;
};

export type ApiErrorResponse = {
  success: false;
  error: {
    code: ErrorCode;
    message: string;
    details: unknown;
  };
};

export const createSuccessResponse = <T>(data: T): ApiSuccessResponse<T> => ({
  success: true,
  data,
});

export const createErrorResponse = (
  code: ErrorCode,
  message: string,
  details: unknown = null,
): ApiErrorResponse => ({
  success: false,
  error: {
    code,
    message,
    details,
  },
});
