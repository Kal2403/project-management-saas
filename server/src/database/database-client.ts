import mongoose from "mongoose";

import { env } from "../config/env.js";
import { createDatabaseLifecycle } from "./database-lifecycle.js";

export const databaseLifecycle = createDatabaseLifecycle({
  adapter: {
    connect: async (uri, options) => {
      await mongoose.connect(uri, options);
    },
    disconnect: async () => {
      await mongoose.disconnect();
    },
    getReadyState: () => mongoose.connection.readyState,
  },
  uri: env.MONGODB_URI,
});
