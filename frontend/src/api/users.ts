import { apiClient } from "./client";
import type { ApiSuccess, PaginationMeta } from "@/types/api";
import type { RoleName } from "@/types/auth";
import type { BusinessUser, CreatedUser } from "@/types/user";

export interface CreateUserPayload {
  full_name: string;
  email: string;
  role: RoleName;
}

export interface UpdateUserPayload {
  full_name?: string;
  role?: RoleName;
  is_active?: boolean;
}

export async function listUsers(page: number, pageSize = 20): Promise<{ items: BusinessUser[]; meta: PaginationMeta }> {
  const { data } = await apiClient.get<ApiSuccess<BusinessUser[]>>("/users", {
    params: { page, page_size: pageSize },
  });
  return { items: data.data, meta: data.meta! };
}

export async function createUser(payload: CreateUserPayload): Promise<CreatedUser> {
  const { data } = await apiClient.post<ApiSuccess<CreatedUser>>("/users", payload);
  return data.data;
}

export async function updateUser(userId: string, payload: UpdateUserPayload): Promise<BusinessUser> {
  const { data } = await apiClient.put<ApiSuccess<BusinessUser>>(`/users/${userId}`, payload);
  return data.data;
}

export async function deleteUser(userId: string): Promise<void> {
  await apiClient.delete(`/users/${userId}`);
}
