import mongoose, { type ClientSession } from "mongoose";

import type { UserDocument } from "../users/user.model.js";
import {
  createUser,
  emailExists,
  findUserByEmailWithPassword,
  updateLastLogin,
} from "../users/user.repository.js";
import { toPublicUser } from "../users/user.mapper.js";
import { AppError } from "../../shared/errors/app-error.js";
import { ERROR_CODES } from "../../shared/errors/error-codes.js";
import { signAccessToken } from "../../shared/security/access-token.service.js";
import {
  hashPassword,
  verifyPassword,
} from "../../shared/security/password.service.js";
import { createRefreshToken } from "../../shared/security/refresh-token.service.js";
import {
  createRefreshTokenSession,
} from "./refresh-token.repository.js";
import type { CreateRefreshTokenInput } from "./refresh-token.types.js";
import type { LoginInput, RegisterInput } from "./auth.schemas.js";
import type { AuthRequestMetadata, AuthResult } from "./auth.types.js";

type SessionRecord = { id: string };

export interface AuthServiceDependencies {
  createRefreshTokenMaterial: typeof createRefreshToken;
  createSession(input: CreateRefreshTokenInput, session: ClientSession): Promise<SessionRecord>;
  createUser(input: {
    email: string;
    name: string;
    passwordHash: string;
  }, session: ClientSession): Promise<UserDocument>;
  emailExists(email: string): Promise<boolean>;
  findUserWithPassword(email: string): Promise<UserDocument | null>;
  getDummyPasswordHash(): Promise<string>;
  hashPassword(password: string): Promise<string>;
  runInTransaction<T>(operation: (session: ClientSession) => Promise<T>): Promise<T>;
  signAccessToken(userId: string): Promise<string>;
  updateLastLogin(userId: string, now: Date, session: ClientSession): Promise<UserDocument | null>;
  verifyPassword(password: string, passwordHash: string): Promise<boolean>;
}

let dummyPasswordHashPromise: Promise<string> | undefined;

const getDummyPasswordHash = (): Promise<string> => {
  dummyPasswordHashPromise ??= hashPassword(
    "authentication timing fallback 42",
  );

  return dummyPasswordHashPromise;
};

export const authServiceDependencies: AuthServiceDependencies = {
  createRefreshTokenMaterial: createRefreshToken,
  createSession: async (input, transactionSession) => {
    const token = await createRefreshTokenSession(input, transactionSession);
    return { id: token._id.toString() };
  },
  createUser,
  emailExists,
  findUserWithPassword: findUserByEmailWithPassword,
  getDummyPasswordHash,
  hashPassword,
  runInTransaction: (operation) => mongoose.connection.transaction(operation),
  signAccessToken: (userId) => signAccessToken({ userId }),
  updateLastLogin,
  verifyPassword,
};

const createEmailConflictError = (): AppError =>
  new AppError({
    code: ERROR_CODES.EMAIL_ALREADY_EXISTS,
    message: "An account with this email already exists",
    statusCode: 409,
  });

const createInvalidCredentialsError = (): AppError =>
  new AppError({
    code: ERROR_CODES.INVALID_CREDENTIALS,
    message: "Invalid email or password",
    statusCode: 401,
  });

const createSessionError = (): AppError =>
  new AppError({
    code: ERROR_CODES.AUTH_SESSION_CREATION_FAILED,
    message: "Unable to create authentication session",
    statusCode: 500,
  });

const isDuplicateKeyError = (error: unknown): boolean =>
  error instanceof Error &&
  "code" in error &&
  (error as Error & { code: number }).code === 11000;

const normalizeUserAgent = (userAgent: string | null): string | null =>
  userAgent?.slice(0, 500) ?? null;

export const createAuthService = (
  dependencies: AuthServiceDependencies = authServiceDependencies,
) => {
  const issueSession = async (
    userId: string,
    metadata: AuthRequestMetadata,
    now: Date,
    transactionSession: ClientSession,
  ) => {
    const refresh = dependencies.createRefreshTokenMaterial(now);
    const accessToken = await dependencies.signAccessToken(userId);
    const session = await dependencies.createSession({
      expiresAt: refresh.expiresAt,
      familyId: refresh.familyId,
      ipHash: null,
      tokenHash: refresh.tokenHash,
      userAgent: normalizeUserAgent(metadata.userAgent),
      userId,
    }, transactionSession);

    return {
      accessToken,
      refreshToken: refresh.token,
      sessionId: session.id,
    };
  };

  const register = async (
    input: RegisterInput,
    metadata: AuthRequestMetadata,
    now: Date = new Date(),
  ): Promise<AuthResult> => {
    if (await dependencies.emailExists(input.email)) {
      throw createEmailConflictError();
    }

    const passwordHash = await dependencies.hashPassword(input.password);
    try {
      return await dependencies.runInTransaction(async (transactionSession) => {
        const user = await dependencies.createUser({
          email: input.email,
          name: input.name,
          passwordHash,
        }, transactionSession);
        const session = await issueSession(
          user._id.toString(), metadata, now, transactionSession,
        );

        return {
          accessToken: session.accessToken,
          refreshToken: session.refreshToken,
          user: toPublicUser(user),
        };
      });
    } catch (error) {
      if (isDuplicateKeyError(error)) {
        throw createEmailConflictError();
      }
      throw createSessionError();
    }
  };

  const login = async (
    input: LoginInput,
    metadata: AuthRequestMetadata,
    now: Date = new Date(),
  ): Promise<AuthResult> => {
    const user = await dependencies.findUserWithPassword(input.email);

    if (!user) {
      const dummyHash = await dependencies.getDummyPasswordHash();
      await dependencies.verifyPassword(input.password, dummyHash);
      throw createInvalidCredentialsError();
    }

    if (!(await dependencies.verifyPassword(input.password, user.passwordHash))) {
      throw createInvalidCredentialsError();
    }

    try {
      return await dependencies.runInTransaction(async (transactionSession) => {
        const session = await issueSession(
          user._id.toString(), metadata, now, transactionSession,
        );
        const updatedUser = await dependencies.updateLastLogin(
          user._id.toString(), now, transactionSession,
        );

        if (!updatedUser) {
          throw new Error("User disappeared while updating last login");
        }

        return {
          accessToken: session.accessToken,
          refreshToken: session.refreshToken,
          user: toPublicUser(updatedUser),
        };
      });
    } catch {
      throw createSessionError();
    }
  };

  return { login, register };
};

export const authService = createAuthService();
