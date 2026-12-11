import { z } from "zod";

export const forgotPasswordSchema = z.object({
  email: z.email({
    error: "Please enter a valid email address",
  }),
});

export const resetOtpSchema = z.object({
  otp: z
    .string()
    .regex(/^[0-9]{6}$/, { error: "Verification code must be 6 digits" }),
});

export const resetPasswordSchema = z
  .object({
    password: z
      .string()
      .refine(
        (password) => new TextEncoder().encode(password).length <= 72,
        "Password is too long",
      )
      .min(8, {
        error: "Password must be at least 8 characters",
      })
      .regex(/[a-z]/, {
        error: "Password must contain a lowercase letter",
      })
      .regex(/[A-Z]/, {
        error: "Password must contain an uppercase letter",
      })
      .regex(/[0-9]/, {
        error: "Password must contain a number",
      })
      .regex(/[^A-Za-z0-9]/, {
        error: "Password must contain a special character",
      }),

    confirmPassword: z.string(),
  })
  .refine((data) => data.password === data.confirmPassword, {
    error: "Passwords do not match",
    path: ["confirmPassword"],
  });

export type ForgotPasswordFormData = z.infer<typeof forgotPasswordSchema>;

export type ResetOtpFormData = z.infer<typeof resetOtpSchema>;

export type ResetPasswordFormData = z.infer<typeof resetPasswordSchema>;
