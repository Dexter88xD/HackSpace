import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useMutation } from "@tanstack/react-query";
import axios from "axios";

import { forgotPassword, verifyResetOtp, updatePassword } from "@/api/auth";

import type {
  ForgotPasswordFormData,
  ResetOtpFormData,
  ResetPasswordFormData,
} from "@/schemas/forgot-password.schema";

import {
  forgotPasswordSchema,
  resetOtpSchema,
  resetPasswordSchema,
} from "@/schemas/forgot-password.schema";

import {
  InputOTP,
  InputOTPGroup,
  InputOTPSeparator,
  InputOTPSlot,
} from "@/components/ui/input-otp";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

type Step = "email" | "otp" | "password";

function getErrorMessage(error: unknown): string {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message;

    if (Array.isArray(message)) return message.join(", ");

    if (typeof message === "string") return message;
  }

  return "Something went wrong. Please try again.";
}

export default function ForgotPassword() {
  const navigate = useNavigate();

  const [step, setStep] = useState<Step>("email");
  const [email, setEmail] = useState("");
  const [resetToken, setResetToken] = useState("");
  const [error, setError] = useState("");

  const emailForm = useForm<ForgotPasswordFormData>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: {
      email: "",
    },
  });

  const otpForm = useForm<ResetOtpFormData>({
    resolver: zodResolver(resetOtpSchema),
    defaultValues: {
      otp: "",
    },
  });

  const passwordForm = useForm<ResetPasswordFormData>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: {
      password: "",
      confirmPassword: "",
    },
  });

  const forgotMutation = useMutation({
    mutationFn: forgotPassword,

    onSuccess: (_, variables) => {
      setEmail(variables.email);
      setError("");
      otpForm.reset();
      setStep("otp");
    },

    onError: (error) => {
      setError(getErrorMessage(error));
    },
  });

  const verifyMutation = useMutation({
    mutationFn: verifyResetOtp,

    onSuccess: (data) => {
      if (!data.resetToken) {
        setError("No reset token received.");
        return;
      }

      setResetToken(data.resetToken);
      setError("");
      otpForm.reset();
      setStep("password");
    },

    onError: (error) => {
      setError(getErrorMessage(error));
    },
  });

  const passwordMutation = useMutation({
    mutationFn: updatePassword,

    onSuccess: () => {
      setResetToken("");
      passwordForm.reset();
      navigate("/login", {
        replace: true,
        state: { passwordUpdated: true },
      });
    },

    onError: (error) => {
      setError(getErrorMessage(error));
    },
  });

  const isPending =
    forgotMutation.isPending ||
    verifyMutation.isPending ||
    passwordMutation.isPending;

  function restart() {
    setStep("email");
    setError("");
    setResetToken("");
    otpForm.reset();
    passwordForm.reset();
  }

  return (
    <div className="flex min-h-vh w-full items-center justify-center p-6 md:p-10">
      <div className="w-full max-w-md space-y-6 rounded-xl border bg-card p-8">
        {/* STEP 1: EMAIL */}

        {step === "email" && (
          <form
            className="space-y-4"
            onSubmit={emailForm.handleSubmit((data) => {
              setError("");
              forgotMutation.mutate(data);
            })}
          >
            <h1 className="text-2xl font-bold">Forgot your password?</h1>

            <p className="text-sm text-muted-foreground">
              Enter your email to receive a verification code.
            </p>

            <div className="space-y-2">
              <Label htmlFor="email">Email</Label>

              <Input
                id="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                disabled={isPending}
                {...emailForm.register("email")}
              />

              <p className="text-sm text-destructive">
                {emailForm.formState.errors.email?.message}
              </p>
            </div>

            <Button type="submit" className="w-full" disabled={isPending}>
              {isPending ? "Sending..." : "Send code"}
            </Button>
          </form>
        )}

        {/* STEP 2: OTP */}

        {step === "otp" && (
          <form
            className="space-y-4"
            onSubmit={otpForm.handleSubmit((data) => {
              setError("");

              verifyMutation.mutate({
                email,
                otp: data.otp,
              });
            })}
          >
            <h1 className="text-2xl font-bold">Enter your recovery code</h1>

            <p className="text-sm text-muted-foreground">
              If an eligible account exists, a code has been sent to {email}.
              You can request another code every 3 minutes.
            </p>

            <div className="space-y-2">
              <Label htmlFor="otp">Verification code</Label>

              <Controller
                name="otp"
                control={otpForm.control}
                render={({ field }) => (
                  <InputOTP
                    maxLength={6}
                    id="otp"
                    value={field.value}
                    onChange={field.onChange}
                    disabled={isPending}
                  >
                    <InputOTPGroup className="*:data-[slot=input-otp-slot]:h-12 *:data-[slot=input-otp-slot]:w-11 *:data-[slot=input-otp-slot]:text-xl">
                      <InputOTPSlot index={0} />
                      <InputOTPSlot index={1} />
                      <InputOTPSlot index={2} />
                    </InputOTPGroup>

                    <InputOTPSeparator className="mx-2" />

                    <InputOTPGroup className="*:data-[slot=input-otp-slot]:h-12 *:data-[slot=input-otp-slot]:w-11 *:data-[slot=input-otp-slot]:text-xl">
                      <InputOTPSlot index={3} />
                      <InputOTPSlot index={4} />
                      <InputOTPSlot index={5} />
                    </InputOTPGroup>
                  </InputOTP>
                )}
              />

              <p className="text-sm text-destructive">
                {otpForm.formState.errors.otp?.message}
              </p>
            </div>

            <Button type="submit" className="w-full" disabled={isPending}>
              {isPending ? "Verifying..." : "Verify code"}
            </Button>

            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={isPending}
              onClick={restart}
            >
              Change email or request another code
            </Button>
          </form>
        )}

        {/* STEP 3: PASSWORD */}

        {step === "password" && (
          <form
            className="space-y-4"
            onSubmit={passwordForm.handleSubmit((data) => {
              setError("");

              passwordMutation.mutate({
                resetToken,
                ...data,
              });
            })}
          >
            <h1 className="text-2xl font-bold">Reset your password</h1>

            <p className="text-sm text-muted-foreground">
              Choose a new password for your account.
            </p>

            <div className="space-y-2">
              <Label htmlFor="password">New password</Label>

              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                disabled={isPending}
                {...passwordForm.register("password")}
              />

              <p className="text-sm text-destructive">
                {passwordForm.formState.errors.password?.message}
              </p>
            </div>

            <div className="space-y-2">
              <Label htmlFor="confirmPassword">Confirm password</Label>

              <Input
                id="confirmPassword"
                type="password"
                autoComplete="new-password"
                disabled={isPending}
                {...passwordForm.register("confirmPassword")}
              />

              <p className="text-sm text-destructive">
                {passwordForm.formState.errors.confirmPassword?.message}
              </p>
            </div>

            <Button
              type="submit"
              className="w-full"
              disabled={isPending || !resetToken}
            >
              {isPending ? "Updating..." : "Reset password"}
            </Button>

            <Button
              type="button"
              variant="outline"
              className="w-full"
              disabled={isPending}
              onClick={restart}
            >
              Restart password recovery
            </Button>
          </form>
        )}

        {error && (
          <p role="alert" className="text-sm text-destructive">
            {error}
          </p>
        )}

        <Link to="/login" className="block text-center text-sm hover:underline">
          Back to sign in
        </Link>
      </div>
    </div>
  );
}
