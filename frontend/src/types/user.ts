export interface User {
  id: number;
  username: string;
  fullName: string;
  email: string;
  emailVerified: boolean;
}

export interface PublicUser {
  id: number;
  username: string;
  fullName: string;
  bio: string | null;
  major: string | null;
  organizationName: string | null;
  avatarUrl: string | null;
  skills: string[];
}

export interface SearchUser {
  id: number;
  username: string;
  fullName: string;
  avatarUrl: string | null;
}
