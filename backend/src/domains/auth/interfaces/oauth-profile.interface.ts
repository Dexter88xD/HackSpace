export interface OAuthProfile {
  providerUserId: string;
  username: string;
  fullName: string;
  email: string | null;
  emailVerified: boolean;
}
