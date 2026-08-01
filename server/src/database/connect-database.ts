import { databaseLifecycle } from "./database-client.js";

export const connectDatabase = async (): Promise<void> => {
  await databaseLifecycle.connectDatabase();
  console.log("MongoDB connected");
};
