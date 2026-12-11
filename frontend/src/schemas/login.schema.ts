import { z } from "zod";

export const loginSchema = z.object({
  identifier: z.string().trim().min(1, "Username or email is required"),
  password: z
    .string()
    .refine(
      (password) => new TextEncoder().encode(password).length <= 72,
      "Password is too long",
    )
    .min(1, { error: "Password is required" }),
});

export type LoginFormData = z.infer<typeof loginSchema>;
