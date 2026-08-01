import { Schema, model } from "mongoose";
import type { HydratedDocument } from "mongoose";

import type { UserPersistence } from "./user.types.js";

const removePasswordHash = (_document: unknown, value: Record<string, unknown>) => {
  Reflect.deleteProperty(value, "passwordHash");

  return value;
};

const userSchema = new Schema<UserPersistence>(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },
    passwordHash: {
      type: String,
      required: true,
      select: false,
    },
    avatarUrl: {
      type: String,
      default: null,
    },
    emailVerified: {
      type: Boolean,
      default: false,
    },
    lastLoginAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
    strict: "throw",
    toJSON: { transform: removePasswordHash },
    toObject: { transform: removePasswordHash },
    versionKey: false,
  },
);

userSchema.index({ email: 1 }, { unique: true });

export type UserDocument = HydratedDocument<UserPersistence>;
export const UserModel = model<UserPersistence>("User", userSchema);
