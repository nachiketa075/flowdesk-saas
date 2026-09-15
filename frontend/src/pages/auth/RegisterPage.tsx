import { useState } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm } from "react-hook-form";
import { Link, useNavigate } from "react-router-dom";

import { AuthSubmitButton } from "@/features/auth/AuthSubmitButton";
import { Input } from "@/components/ui/Input";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { registerSchema, type RegisterFormValues } from "@/features/auth/schemas";
import { getErrorMessage } from "@/utils/errors";
import { resolveLandingPath } from "@/layouts/accessControl";
import { AuthExperienceLayout } from "@/layouts/AuthExperienceLayout";
import { AuthPasswordInput } from "@/features/auth/AuthPasswordInput";

export function RegisterPage() {
  const { register: registerBusiness } = useAuth();
  const { error: toastError } = useToast();
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);

  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RegisterFormValues>({ resolver: zodResolver(registerSchema) });

  const onSubmit = async (values: RegisterFormValues) => {
    setIsSubmitting(true);
    try {
      const user = await registerBusiness(values);
      const permissions = new Set(user.permissions);
      navigate(resolveLandingPath((code) => permissions.has(code)), { replace: true });
    } catch (error) {
      toastError("Registration failed", getErrorMessage(error));
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <AuthExperienceLayout variant="register" title="Create your account" description="Start managing your business from one place.">

      <form onSubmit={handleSubmit(onSubmit)} className="auth-form mt-6 flex flex-col gap-4" noValidate>
        <Input
          label="Business name"
          placeholder="Your business name"
          className="h-12 rounded-xl focus:border-blue-600 focus:ring-blue-500/40"
          autoComplete="organization"
          error={errors.business_name?.message}
          {...register("business_name")}
        />
        <Input
          label="Your full name"
          placeholder="Your full name"
          className="h-12 rounded-xl focus:border-blue-600 focus:ring-blue-500/40"
          autoComplete="name"
          error={errors.full_name?.message}
          {...register("full_name")}
        />
        <Input
          label="Email address"
          placeholder="you@company.com"
          className="h-12 rounded-xl focus:border-blue-600 focus:ring-blue-500/40"
          type="email"
          autoComplete="email"
          error={errors.email?.message}
          {...register("email")}
        />
        <div>
        <AuthPasswordInput
          id="register-password"
          autoComplete="new-password"
          hint="At least 8 characters, with a letter and a number"
          error={errors.password?.message}
          {...register("password")}
        />
        </div>
        <AuthSubmitButton isLoading={isSubmitting}>
          Create account
        </AuthSubmitButton>
      </form>

      <p className="mt-7 text-center text-sm text-slate-500">
        Already have an account?{" "}
        <Link to="/login" className="public-link font-semibold text-blue-600 transition-colors hover:text-blue-700">
          Sign in
        </Link>
      </p>
    </AuthExperienceLayout>
  );
}
