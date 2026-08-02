export interface AccessTokenSubject {
  userId: string;
}

export interface VerifiedAccessToken {
  expiresAt: number;
  issuedAt: number;
  tokenId: string;
  userId: string;
}
