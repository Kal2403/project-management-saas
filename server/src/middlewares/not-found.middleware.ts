import type { RequestHandler } from "express";

import { AppError } from "../shared/errors/app-error.js";
import { ERROR_CODES } from "../shared/errors/error-codes.js";

export const notFoundMiddleware: RequestHandler = (request, _response, next) => {
  next(
    new AppError({
      code: ERROR_CODES.ROUTE_NOT_FOUND,
      message: `Route ${request.method} ${request.originalUrl} not found`,
      statusCode: 404,
    }),
  );
};
