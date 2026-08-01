import { app } from "./app.js";
import { env } from "./config/env.js";
import { connectDatabase } from "./database/connect-database.js";
import { disconnectDatabase } from "./database/disconnect-database.js";
import { startServer } from "./server-lifecycle.js";

const logUnexpectedError = (message: string, error: unknown): void => {
  const diagnostics =
    error instanceof Error
      ? {
          name: error.name,
          stackFrames: error.stack?.split("\n").slice(1).join("\n") ?? null,
        }
      : { name: "UnknownError", stackFrames: null };

  console.error(message, diagnostics);
};

const bootstrap = async (): Promise<void> => {
  const { shutdown } = await startServer({
    connectDatabase,
    disconnectDatabase,
    listen: app.listen.bind(app),
    port: env.PORT,
  });

  console.log(`Server running at http://localhost:${env.PORT}`);

  const handleSignal = (signal: NodeJS.Signals): void => {
    console.log(`${signal} received. Shutting down...`);

    void shutdown()
      .then(() => {
        console.log("Application shutdown completed");
      })
      .catch((error: unknown) => {
        logUnexpectedError("Application shutdown failed", error);
        process.exitCode = 1;
      });
  };

  process.once("SIGINT", handleSignal);
  process.once("SIGTERM", handleSignal);
};

void bootstrap().catch((error: unknown) => {
  logUnexpectedError("Application startup failed", error);
  process.exitCode = 1;
});
