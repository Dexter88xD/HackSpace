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

// The login cookie is httpOnly (JavaScript can't read it), so we keep our own
// note that someone signed in.
const SIGNED_IN = "signedIn";

export const startOAuth = (provider: OAuthProvider) => {
  localStorage.setItem(SIGNED_IN, "1");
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
  localStorage.setItem(SIGNED_IN, "1");
  return response.data;
};

export const logout = async () => {
  const response = await api.post("/auth/logout");
  localStorage.removeItem(SIGNED_IN);
  return response.data;
};

export const resend = async (email: string) => {
  const response = await api.post("/auth/resend-code", { email });
  return response.data;
};

export class NotSignedInError extends Error {}

export async function getMe(): Promise<AuthenticatedUser> {
  // Guests don't call /auth/me, so the browser never logs a 401 for them.
  if (!localStorage.getItem(SIGNED_IN)) {
    throw new NotSignedInError("Not signed in");
  }

  try {
    const response = await api.get<AuthenticatedUser>("/auth/me");
    return response.data;
  } catch (error) {
    if (!isAxiosError(error) || error.response?.status !== 401) throw error;
    localStorage.removeItem(SIGNED_IN); // the session expired or was revoked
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
