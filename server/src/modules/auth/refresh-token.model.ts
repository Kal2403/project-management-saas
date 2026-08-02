import { Schema, model } from "mongoose";
import type { HydratedDocument } from "mongoose";

import type { RefreshTokenPersistence } from "./refresh-token.types.js";

const removeSensitiveFields = (
  _document: unknown,
  value: Record<string, unknown>,
) => {
  Reflect.deleteProperty(value, "tokenHash");
  Reflect.deleteProperty(value, "ipHash");

  return value;
};

const refreshTokenSchema = new Schema<RefreshTokenPersistence>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    tokenHash: {
      type: String,
      required: true,
      select: false,
    },
    familyId: {
      type: String,
      required: true,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    revokedAt: {
      type: Date,
      default: null,
    },
    revokeReason: {
      type: String,
      default: null,
      maxlength: 100,
    },
    replacedByTokenId: {
      type: Schema.Types.ObjectId,
      ref: "RefreshToken",
      default: null,
    },
    userAgent: {
      type: String,
      default: null,
      maxlength: 500,
    },
    ipHash: {
      type: String,
      default: null,
      select: false,
    },
  },
  {
    timestamps: true,
    strict: "throw",
    toJSON: { transform: removeSensitiveFields },
    toObject: { transform: removeSensitiveFields },
    versionKey: false,
  },
);

refreshTokenSchema.index({ tokenHash: 1 }, { unique: true });
refreshTokenSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
refreshTokenSchema.index({ userId: 1, revokedAt: 1 });
refreshTokenSchema.index({ familyId: 1, revokedAt: 1 });

export type RefreshTokenDocument =
  HydratedDocument<RefreshTokenPersistence>;
export const RefreshTokenModel = model<RefreshTokenPersistence>(
  "RefreshToken",
  refreshTokenSchema,
);
