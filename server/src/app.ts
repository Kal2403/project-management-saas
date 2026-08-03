import express from "express";
import cookieParser from "cookie-parser";

import { databaseLifecycle } from "./database/database-client.js";
import {
  DATABASE_STATUSES,
  type DatabaseStatus,
} from "./database/database.types.js";
import { errorHandlerMiddleware } from "./middlewares/error-handler.middleware.js";
import { notFoundMiddleware } from "./middlewares/not-found.middleware.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { createSuccessResponse } from "./shared/http/api-response.js";

type AppDependencies = {
  getDatabaseStatus: () => DatabaseStatus;
};

export const createApp = ({ getDatabaseStatus }: AppDependencies) => {
  const app = express();

  app.use(cookieParser());
  app.use(express.json());

  app.get("/api/v1/health", (_request, response) => {
    const database = getDatabaseStatus();
    const isConnected = database === DATABASE_STATUSES.CONNECTED;

    response.status(isConnected ? 200 : 503).json(
      createSuccessResponse({
        database,
        status: isConnected ? "ok" : "degraded",
        timestamp: new Date().toISOString(),
        uptime: process.uptime(),
      }),
    );
  });

  app.use("/api/v1/auth", authRouter);

  app.use(notFoundMiddleware);
  app.use(errorHandlerMiddleware);

  return app;
};

export const app = createApp({
  getDatabaseStatus: databaseLifecycle.getDatabaseStatus,
});
