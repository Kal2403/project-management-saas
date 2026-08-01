import { z } from "zod";

export const userNameSchema = z.string().trim().min(2).max(80);

export const userEmailSchema = z.string().trim().toLowerCase().email();

export const createUserSchema = z
  .object({
    name: userNameSchema,
    email: userEmailSchema,
    passwordHash: z.string().min(1),
    avatarUrl: z.url().nullable().optional(),
  })
  .strict();

export type CreateUserData = z.infer<typeof createUserSchema>;
