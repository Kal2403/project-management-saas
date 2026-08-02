import argon2 from "argon2";

const MIN_PASSWORD_LENGTH = 12;
const MAX_PASSWORD_LENGTH = 128;
const MAX_PASSWORD_BYTES = 512;

const ARGON2_OPTIONS = Object.freeze({
  hashLength: 32,
  memoryCost: 65_536,
  parallelism: 1,
  timeCost: 3,
  type: argon2.argon2id,
});

const isPasswordWithinLimits = (password: string): boolean =>
  password.length >= MIN_PASSWORD_LENGTH &&
  password.length <= MAX_PASSWORD_LENGTH &&
  Buffer.byteLength(password, "utf8") <= MAX_PASSWORD_BYTES;

export const hashPassword = async (password: string): Promise<string> => {
  if (!isPasswordWithinLimits(password)) {
    throw new Error("Password must contain between 12 and 128 characters");
  }

  return argon2.hash(password, ARGON2_OPTIONS);
};

export const verifyPassword = async (
  password: string,
  passwordHash: string,
): Promise<boolean> => {
  if (!isPasswordWithinLimits(password) || passwordHash.length === 0) {
    return false;
  }

  try {
    return await argon2.verify(passwordHash, password);
  } catch {
    return false;
  }
};
