import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Link, useLocation, useNavigate } from "react-router-dom";

import { AuthSubmitButton } from "@/features/auth/AuthSubmitButton";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { loginSchema, type LoginFormValues } from "@/features/auth/schemas";
import { getErrorMessage } from "@/utils/errors";
import { resolveRedirectTarget } from "@/layouts/accessControl";
import { AuthExperienceLayout } from "@/layouts/AuthExperienceLayout";
import { AuthPasswordInput } from "@/features/auth/AuthPasswordInput";

export function LoginPage() {
  const { login } = useAuth();
  const { error: toastError } = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<LoginFormValues>({ resolver: zodResolver(loginSchema) });

  const onSubmit = async (values: LoginFormValues) => {
    setIsSubmitting(true);
    try {
      const user = await login(values.email, values.password);
      const permissions = new Set(user.permissions);
      const requested = (location.state as { from?: string } | null)?.from;
      const redirectTo = resolveRedirectTarget(requested, (code) => permissions.has(code));
      navigate(redirectTo, { replace: true });
    } catch (error) {
      toastError("Login failed", getErrorMessage(error, "Invalid email or password"));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthExperienceLayout variant="login" title="Sign in to your account" description="Welcome back. Enter your details to continue.">
              <form onSubmit={handleSubmit(onSubmit)} className="auth-form mt-7 flex flex-col gap-5" noValidate>
                <Input label="Email address" type="email" autoComplete="email" placeholder="you@company.com" className="h-12 rounded-xl" error={errors.email?.message} {...register("email")} />
                <div>
                  <AuthPasswordInput id="login-password" autoComplete="current-password" error={errors.password?.message} {...register("password")} />
                  <div className="mt-2 flex justify-end"><Link to="/forgot-password" className="public-link text-sm font-medium text-blue-600 transition-colors hover:text-blue-700">Forgot password?</Link></div>
                </div>
                <AuthSubmitButton isLoading={isSubmitting}>Sign in</AuthSubmitButton>
              </form>
              <p className="mt-7 text-center text-sm text-slate-500">Don&apos;t have an account? <Link to="/register" className="public-link font-semibold text-blue-600 transition-colors hover:text-blue-700">Create one</Link></p>
    </AuthExperienceLayout>
  );
}
