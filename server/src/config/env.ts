import "dotenv/config";

import { z } from "zod";

const ACCESS_TOKEN_MAX_SECONDS = 3_600;

const durationToSeconds = (duration: string): number => {
  const match = /^(\d+)(s|m|h)$/.exec(duration);

  if (!match) {
    return Number.POSITIVE_INFINITY;
  }

  const value = Number(match[1]);
  const multiplier = match[2] === "h" ? 3_600 : match[2] === "m" ? 60 : 1;

  return value * multiplier;
};

const envSchema = z.object({
  COOKIE_NAME: z.string().trim().min(1).default("refresh_token"),
  COOKIE_SAME_SITE: z.enum(["lax", "none"]).default("lax"),
  COOKIE_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  JWT_ACCESS_EXPIRES_IN: z
    .string()
    .trim()
    .regex(/^([1-9]\d*)(s|m|h)$/, "JWT_ACCESS_EXPIRES_IN must use s, m, or h")
    .default("15m"),
  JWT_ACCESS_SECRET: z
    .string()
    .regex(/^[A-Za-z0-9_-]+$/, "JWT_ACCESS_SECRET must use base64url encoding")
    .refine(
      (value) => Buffer.from(value, "base64url").byteLength >= 32,
      "JWT_ACCESS_SECRET must represent at least 32 bytes",
    )
    .refine(
      (value) => !/replace|example|placeholder/i.test(value),
      "JWT_ACCESS_SECRET must not use a placeholder",
    ),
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
}).superRefine((value, context) => {
  if (durationToSeconds(value.JWT_ACCESS_EXPIRES_IN) > ACCESS_TOKEN_MAX_SECONDS) {
    context.addIssue({
      code: "custom",
      message: "JWT_ACCESS_EXPIRES_IN must not exceed 1 hour",
      path: ["JWT_ACCESS_EXPIRES_IN"],
    });
  }

  if (value.NODE_ENV === "production" && !value.COOKIE_SECURE) {
    context.addIssue({
      code: "custom",
      message: "COOKIE_SECURE must be true in production",
      path: ["COOKIE_SECURE"],
    });
  }

  if (value.COOKIE_SAME_SITE === "none" && !value.COOKIE_SECURE) {
    context.addIssue({
      code: "custom",
      message: "COOKIE_SECURE must be true when COOKIE_SAME_SITE is none",
      path: ["COOKIE_SECURE"],
    });
  }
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
