import "dotenv/config";

import { z } from "zod";

const envSchema = z.object({
  COOKIE_NAME: z.string().trim().min(1).default("refresh_token"),
  COOKIE_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  JWT_ACCESS_EXPIRES_IN: z
    .string()
    .trim()
    .regex(/^([1-9]\d*)(s|m|h)$/, "JWT_ACCESS_EXPIRES_IN must use s, m, or h")
    .default("15m"),
  JWT_ACCESS_SECRET: z.string().min(32),
  JWT_AUDIENCE: z.string().trim().min(1).default("project-management-saas-client"),
  JWT_ISSUER: z.string().trim().min(1).default("project-management-saas"),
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
  REFRESH_TOKEN_EXPIRES_IN_DAYS: z.coerce.number().int().min(1).max(90).default(30),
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
