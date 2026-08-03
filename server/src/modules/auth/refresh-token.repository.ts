import { Types, type ClientSession } from "mongoose";

import { RefreshTokenModel } from "./refresh-token.model.js";
import type { RefreshTokenDocument } from "./refresh-token.model.js";
import type { CreateRefreshTokenInput } from "./refresh-token.types.js";

export const createRefreshTokenSession = (
  input: CreateRefreshTokenInput,
  session?: ClientSession,
): Promise<RefreshTokenDocument> => {
  const document = {
    ...input,
    userId: new Types.ObjectId(input.userId),
    ipHash: input.ipHash ?? null,
    userAgent: input.userAgent ?? null,
  };

  if (!session) return RefreshTokenModel.create(document);

  return RefreshTokenModel.create([document], { session }).then(([token]) => {
    if (!token) throw new Error("Session creation did not return a document");
    return token;
  });
};

export const findRefreshTokenByHash = (
  tokenHash: string,
): Promise<RefreshTokenDocument | null> =>
  RefreshTokenModel.findOne({ tokenHash }).select("+tokenHash +ipHash").exec();

export const findActiveRefreshTokenByHash = (
  tokenHash: string,
  now: Date = new Date(),
): Promise<RefreshTokenDocument | null> =>
  RefreshTokenModel.findOne({
    tokenHash,
    expiresAt: { $gt: now },
    revokedAt: null,
  })
    .select("+tokenHash +ipHash")
    .exec();

export const revokeRefreshToken = (
  tokenId: string,
  options: {
    reason: string;
    replacedByTokenId?: string;
    revokedAt?: Date;
  },
): Promise<RefreshTokenDocument | null> =>
  RefreshTokenModel.findOneAndUpdate(
    { _id: tokenId, revokedAt: null },
    {
      revokedAt: options.revokedAt ?? new Date(),
      revokeReason: options.reason,
      replacedByTokenId: options.replacedByTokenId
        ? new Types.ObjectId(options.replacedByTokenId)
        : null,
    },
    { returnDocument: "after", runValidators: true },
  ).exec();

export const revokeRefreshTokenFamily = async (
  familyId: string,
  reason: string,
  revokedAt: Date = new Date(),
): Promise<number> => {
  const result = await RefreshTokenModel.updateMany(
    { familyId, revokedAt: null },
    { revokedAt, revokeReason: reason },
    { runValidators: true },
  ).exec();

  return result.modifiedCount;
};

export const revokeAllRefreshTokensForUser = async (
  userId: string,
  reason: string,
  revokedAt: Date = new Date(),
): Promise<number> => {
  const result = await RefreshTokenModel.updateMany(
    { userId: new Types.ObjectId(userId), revokedAt: null },
    { revokedAt, revokeReason: reason },
    { runValidators: true },
  ).exec();

  return result.modifiedCount;
};
