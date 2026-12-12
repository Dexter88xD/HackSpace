import { isAxiosError } from "axios";
import api from "./client";
import type { RegisterFormData } from "@/schemas/register.schema";
import type { VerificationFormData } from "@/schemas/verification.schema";
import type { LoginFormData } from "@/schemas/login.schema";
import type {
  AuthenticatedUser,
  ForgotPasswordData,
  ResetVerificationData,
  ResetVerificationResponse,
  UpdatePasswordData,
  AuthMessageResponse,
  OAuthProvider,
} from "@/types/auth";

export const startOAuth = (provider: OAuthProvider) => {
  const baseUrl = "/api";
  window.location.assign(`${baseUrl}/auth/oauth/${provider}`);
};

export const register = async (data: RegisterFormData) => {
  const response = await api.post("/auth/register", data);
  return response.data;
};

export const verify = async (data: VerificationFormData) => {
  const response = await api.post("/auth/verify", data);
  return response.data;
};

export const login = async (data: LoginFormData) => {
  const response = await api.post("/auth/signin", data);
  return response.data;
};

export const logout = async () => {
  const response = await api.post("/auth/logout");
  return response.data;
};

export const resend = async (email: string) => {
  const response = await api.post("/auth/resend-code", { email });
  return response.data;
};

export class NotSignedInError extends Error {}

// The backend sets a readable "signedIn" cookie next to the httpOnly login
// cookie. Without it we know we're a guest and skip /auth/me, so the browser
// never logs a 401 for guests.
const hasSignedInCookie = () =>
  document.cookie.split("; ").includes("signedIn=1");

export async function getMe(): Promise<AuthenticatedUser> {
  if (!hasSignedInCookie()) throw new NotSignedInError("Not signed in");

  try {
    const response = await api.get<AuthenticatedUser>("/auth/me");
    return response.data;
  } catch (error) {
    if (!isAxiosError(error) || error.response?.status !== 401) throw error;
    // The session expired or was revoked: drop the hint, we're a guest now.
    document.cookie = "signedIn=; Max-Age=0; Path=/; Secure; SameSite=Lax";
    throw new NotSignedInError("Not signed in");
  }
}

export const forgotPassword = async (
  data: ForgotPasswordData,
): Promise<AuthMessageResponse> => {
  const response = await api.post<AuthMessageResponse>(
    "/auth/forgot-password",
    data,
  );
  return response.data;
};

export const verifyResetOtp = async (
  data: ResetVerificationData,
): Promise<ResetVerificationResponse> => {
  const response = await api.post<ResetVerificationResponse>(
    "/auth/verify-reset-otp",
    data,
  );

  return response.data;
};

export const updatePassword = async (
  data: UpdatePasswordData,
): Promise<AuthMessageResponse> => {
  const response = await api.post<AuthMessageResponse>(
    "/auth/update-password",
    data,
  );
  return response.data;
};
