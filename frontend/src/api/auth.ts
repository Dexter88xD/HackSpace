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

// /auth/me answers with an empty body for guests, not a 401.
export class NotSignedInError extends Error {}

export async function getMe(): Promise<AuthenticatedUser> {
  const response = await api.get<AuthenticatedUser>("/auth/me");
  if (!response.data) throw new NotSignedInError("Not signed in");
  return response.data;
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
