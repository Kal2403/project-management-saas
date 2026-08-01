import { databaseLifecycle } from "./database-client.js";

export const disconnectDatabase = async (): Promise<void> => {
  await databaseLifecycle.disconnectDatabase();
  console.log("MongoDB disconnected");
};
