import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Link, useNavigate, useSearchParams } from "react-router-dom";

import { resetPassword } from "@/api/auth";
import { AuthSubmitButton } from "@/features/auth/AuthSubmitButton";
import { AuthExperienceLayout } from "@/layouts/AuthExperienceLayout";
import { AuthPasswordInput } from "@/features/auth/AuthPasswordInput";
import { KeyRound } from "lucide-react";
import { useToast } from "@/context/ToastContext";
import { resetPasswordSchema, type ResetPasswordFormValues } from "@/features/auth/schemas";
import { getErrorMessage } from "@/utils/errors";

export function ResetPasswordPage() {
  const [searchParams] = useSearchParams();
  const token = searchParams.get("token") ?? "";
  const navigate = useNavigate();
  const { success, error: toastError } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ResetPasswordFormValues>({ resolver: zodResolver(resetPasswordSchema) });

  const onSubmit = async (values: ResetPasswordFormValues) => {
    setIsSubmitting(true);
    try {
      await resetPassword(token, values.password);
      success("Password reset", "You can now sign in with your new password.");
      navigate("/login", { replace: true });
    } catch (error) {
      toastError("Reset failed", getErrorMessage(error, "This reset link is invalid or has expired"));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (!token) {
    return (
      <AuthExperienceLayout variant="reset" title="Let's get you a new link">
        <div role="alert" className="auth-status mt-6">
          <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600"><KeyRound aria-hidden="true" className="h-6 w-6" /></span>
          <p className="text-sm leading-6 text-slate-600">This reset link is missing its token. Please use the link from your email.</p>
        </div>
        <Link to="/forgot-password" className="public-secondary mt-7 inline-flex h-12 w-full items-center justify-center rounded-xl border border-slate-200 bg-white text-sm font-semibold text-blue-600">Request a new link</Link>
        <p className="mt-5 text-center text-sm"><Link to="/login" className="public-link font-semibold text-blue-600">Back to sign in</Link></p>
      </AuthExperienceLayout>
    );
  }

  return (
    <AuthExperienceLayout variant="reset" title="Choose a new password" description="Use a strong password to protect your workspace.">
      <form onSubmit={handleSubmit(onSubmit)} className="auth-form mt-6 flex flex-col gap-5" noValidate>
        <div>
          <AuthPasswordInput id="reset-password" label="New password" autoComplete="new-password" hint="At least 8 characters, with a letter and a number" error={errors.password?.message} {...register("password")} />
        </div>
        <div>
          <AuthPasswordInput id="reset-confirm" label="Confirm password" autoComplete="new-password" error={errors.confirmPassword?.message} {...register("confirmPassword")} />
        </div>
        <AuthSubmitButton isLoading={isSubmitting}>Update password</AuthSubmitButton>
      </form>
      <p className="mt-7 text-center text-sm"><Link to="/login" className="public-link font-semibold text-blue-600">Back to sign in</Link></p>
    </AuthExperienceLayout>
  );
}
