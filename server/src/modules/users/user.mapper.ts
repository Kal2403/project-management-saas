import type { UserDocument } from "./user.model.js";
import type { User } from "./user.types.js";

export const toPublicUser = (document: UserDocument): User => ({
  id: document._id.toString(),
  name: document.name,
  email: document.email,
  avatarUrl: document.avatarUrl,
  emailVerified: document.emailVerified,
  lastLoginAt: document.lastLoginAt,
  createdAt: document.createdAt,
  updatedAt: document.updatedAt,
});
