import "dotenv/config";

import { z } from "zod";

const envSchema = z.object({
  MONGODB_URI: z
    .string()
    .trim()
    .regex(
      /^mongodb(?:\+srv)?:\/\/.+/,
      "MONGODB_URI must use the mongodb:// or mongodb+srv:// protocol",
    ),
  NODE_ENV: z
    .enum(["development", "test", "production"])
    .default("development"),
  PORT: z.coerce.number().int().min(1).max(65_535).default(4000),
});

export const parseEnv = (input: NodeJS.ProcessEnv) => {
  const parsedEnv = envSchema.safeParse(input);

  if (!parsedEnv.success) {
    const issues = parsedEnv.error.issues
      .map((issue) => `${issue.path.join(".")}: ${issue.message}`)
      .join("; ");

    throw new Error(`Invalid environment variables: ${issues}`);
  }

  return parsedEnv.data;
};

export const env = Object.freeze(parseEnv(process.env));
