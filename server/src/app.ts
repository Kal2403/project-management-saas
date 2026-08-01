import express from "express";

import { errorHandlerMiddleware } from "./middlewares/error-handler.middleware.js";
import { notFoundMiddleware } from "./middlewares/not-found.middleware.js";
import { createSuccessResponse } from "./shared/http/api-response.js";

const app = express();

app.use(express.json());

app.get("/api/v1/health", (_request, response) => {
  response.status(200).json(
    createSuccessResponse({
      status: "ok",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
    }),
  );
});

app.use(notFoundMiddleware);
app.use(errorHandlerMiddleware);

export { app };
