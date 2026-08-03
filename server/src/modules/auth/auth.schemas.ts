import { z } from "zod";

import {
  userEmailSchema,
  userNameSchema,
} from "../users/user.schemas.js";

export const authPasswordSchema = z
  .string()
  .min(12, "Password must contain at least 12 characters")
  .max(128, "Password must contain at most 128 characters")
  .refine(
    (password) => Buffer.byteLength(password, "utf8") <= 512,
    "Password is too large",
  );

export const registerSchema = z
  .object({
    email: userEmailSchema.max(254),
    name: userNameSchema,
    password: authPasswordSchema,
  })
  .strict();

export const loginSchema = z
  .object({
    email: userEmailSchema.max(254),
    password: authPasswordSchema,
  })
  .strict();

export type RegisterInput = z.infer<typeof registerSchema>;
export type LoginInput = z.infer<typeof loginSchema>;
