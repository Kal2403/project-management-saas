import type { User } from "../users/user.types.js";

export interface AuthRequestMetadata {
  userAgent: string | null;
}

export interface AuthResult {
  accessToken: string;
  refreshToken: string;
  user: User;
}
