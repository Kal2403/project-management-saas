import { UserModel } from "./user.model.js";
import type { UserDocument } from "./user.model.js";
import type { CreateUserInput } from "./user.types.js";

export interface UserStore {
  create(input: CreateUserInput): Promise<UserDocument>;
  deleteById(id: string): Promise<UserDocument | null>;
  findById(id: string): Promise<UserDocument | null>;
  findByEmail(email: string): Promise<UserDocument | null>;
  findByEmailWithPassword(email: string): Promise<UserDocument | null>;
  existsByEmail(email: string): Promise<boolean>;
  updateLastLogin(userId: string, lastLoginAt: Date): Promise<UserDocument | null>;
}

const normalizeEmail = (email: string): string => email.trim().toLowerCase();

const mongooseUserStore: UserStore = {
  create: async (input) => UserModel.create(input),
  deleteById: async (id) => UserModel.findByIdAndDelete(id).exec(),
  findById: async (id) => UserModel.findById(id).exec(),
  findByEmail: async (email) => UserModel.findOne({ email }).exec(),
  findByEmailWithPassword: async (email) =>
    UserModel.findOne({ email }).select("+passwordHash").exec(),
  existsByEmail: async (email) => (await UserModel.exists({ email })) !== null,
  updateLastLogin: async (userId, lastLoginAt) =>
    UserModel.findByIdAndUpdate(
      userId,
      { lastLoginAt },
      { returnDocument: "after", runValidators: true },
    ).exec(),
};

export const createUserRepository = (store: UserStore) => ({
  createUser: (input: CreateUserInput): Promise<UserDocument> =>
    store.create({
      ...input,
      email: normalizeEmail(input.email),
      name: input.name.trim(),
    }),
  deleteUserById: (id: string): Promise<UserDocument | null> =>
    store.deleteById(id),
  findUserById: (id: string): Promise<UserDocument | null> => store.findById(id),
  findUserByEmail: (email: string): Promise<UserDocument | null> =>
    store.findByEmail(normalizeEmail(email)),
  findUserByEmailWithPassword: (
    email: string,
  ): Promise<UserDocument | null> =>
    store.findByEmailWithPassword(normalizeEmail(email)),
  emailExists: (email: string): Promise<boolean> =>
    store.existsByEmail(normalizeEmail(email)),
  updateLastLogin: (
    userId: string,
    lastLoginAt: Date = new Date(),
  ): Promise<UserDocument | null> => store.updateLastLogin(userId, lastLoginAt),
});

export const userRepository = createUserRepository(mongooseUserStore);

export const {
  createUser,
  deleteUserById,
  emailExists,
  findUserByEmail,
  findUserByEmailWithPassword,
  findUserById,
  updateLastLogin,
} = userRepository;
