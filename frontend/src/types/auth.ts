import type { ReactNode } from "react";

export type UserRole = "ROLE_USER" | "ROLE_ADMIN";

export interface AuthenticatedUser {
  id: number;
  username: string;
  fullName: string;
  email: string;
  emailVerified: boolean;
  role: UserRole;
}

export interface ForgotPasswordData {
  email: string;
}

export interface ResetVerificationData {
  email: string;
  otp: string;
}

export interface ResetVerificationResponse {
  resetToken: string;
  message: string;
}

export interface UpdatePasswordData {
  resetToken: string;
  password: string;
  confirmPassword: string;
}

export interface AuthMessageResponse {
  message: string;
}

export type ProtectedRouteProps = {
  children: ReactNode;
  requiredRole?: UserRole;
};

export type OAuthProvider = "google" | "42";
