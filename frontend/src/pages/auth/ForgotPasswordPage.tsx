import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Link } from "react-router-dom";
import { MailCheck } from "lucide-react";

import { forgotPassword } from "@/api/auth";
import { AuthSubmitButton } from "@/features/auth/AuthSubmitButton";
import { AuthExperienceLayout } from "@/layouts/AuthExperienceLayout";
import { Input } from "@/components/ui/Input";
import { useToast } from "@/context/ToastContext";
import { forgotPasswordSchema, type ForgotPasswordFormValues } from "@/features/auth/schemas";
import { getErrorMessage } from "@/utils/errors";

export function ForgotPasswordPage() {
  const { error: toastError } = useToast();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isSent, setIsSent] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ForgotPasswordFormValues>({ resolver: zodResolver(forgotPasswordSchema) });

  const onSubmit = async (values: ForgotPasswordFormValues) => {
    setIsSubmitting(true);
    try {
      await forgotPassword(values.email);
      setIsSent(true);
    } catch (error) {
      toastError("Something went wrong", getErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isSent) {
    return (
      <AuthExperienceLayout variant="forgot" title="Check your email">
        <div role="status" className="auth-status mt-6">
          <span className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl bg-blue-50 text-blue-600"><MailCheck aria-hidden="true" className="h-6 w-6" /></span>
          <p className="text-sm leading-6 text-slate-600">If an account exists for that address, we&apos;ve sent a link to reset your password.</p>
        </div>
        <Link to="/login" className="public-secondary mt-7 inline-flex h-12 w-full items-center justify-center rounded-xl border border-slate-200 bg-white text-sm font-semibold text-blue-600">Back to sign in</Link>
      </AuthExperienceLayout>
    );
  }

  return (
    <AuthExperienceLayout variant="forgot" title="Reset your password" description="Enter the email associated with your account and we'll send you a reset link.">
      <form onSubmit={handleSubmit(onSubmit)} className="auth-form mt-6 flex flex-col gap-5" noValidate>
        <Input label="Email" type="email" autoComplete="email" placeholder="you@company.com" className="h-12 rounded-xl focus:border-blue-600 focus:ring-blue-500/40" error={errors.email?.message} {...register("email")} />
        <AuthSubmitButton isLoading={isSubmitting}>Send reset link</AuthSubmitButton>
      </form>
      <p className="mt-7 text-center text-sm"><Link to="/login" className="public-link font-semibold text-blue-600 hover:text-blue-700">Back to sign in</Link></p>
    </AuthExperienceLayout>
  );
}
