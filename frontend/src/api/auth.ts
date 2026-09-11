import { apiClient } from "./client";
import type { ApiSuccess } from "@/types/api";
import type { AuthTokenResponse, CurrentUser } from "@/types/auth";

export interface RegisterPayload {
  business_name: string;
  full_name: string;
  email: string;
  password: string;
}

export interface LoginPayload {
  email: string;
  password: string;
}

export async function register(payload: RegisterPayload): Promise<AuthTokenResponse> {
  const { data } = await apiClient.post<ApiSuccess<AuthTokenResponse>>("/auth/register", payload);
  return data.data;
}

export async function login(payload: LoginPayload): Promise<AuthTokenResponse> {
  const { data } = await apiClient.post<ApiSuccess<AuthTokenResponse>>("/auth/login", payload);
  return data.data;
}

export async function logout(): Promise<void> {
  await apiClient.post("/auth/logout");
}

export async function fetchMe(): Promise<CurrentUser> {
  const { data } = await apiClient.get<ApiSuccess<CurrentUser>>("/auth/me");
  return data.data;
}

export async function refreshToken(): Promise<{ access_token: string; expires_in: number }> {
  const { data } = await apiClient.post<ApiSuccess<{ access_token: string; expires_in: number }>>(
    "/auth/refresh",
  );
  return data.data;
}

export async function changePassword(currentPassword: string, newPassword: string): Promise<void> {
  await apiClient.post("/auth/change-password", {
    current_password: currentPassword,
    new_password: newPassword,
  });
}

export async function forgotPassword(email: string): Promise<void> {
  await apiClient.post("/auth/forgot-password", { email });
}

export async function resetPassword(token: string, newPassword: string): Promise<void> {
  await apiClient.post("/auth/reset-password", { token, new_password: newPassword });
}
