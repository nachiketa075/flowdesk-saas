import { apiClient } from "./client";
import type { ApiSuccess, PaginationMeta } from "@/types/api";
import type { Category, CategoryPayload } from "@/types/category";

export async function listCategories(search?: string): Promise<{ items: Category[]; meta: PaginationMeta }> {
  const { data } = await apiClient.get<ApiSuccess<Category[]>>("/categories", {
    params: { page: 1, page_size: 200, search: search || undefined },
  });
  return { items: data.data, meta: data.meta! };
}

export async function createCategory(payload: CategoryPayload): Promise<Category> {
  const { data } = await apiClient.post<ApiSuccess<Category>>("/categories", payload);
  return data.data;
}

export async function updateCategory(id: string, payload: Partial<CategoryPayload>): Promise<Category> {
  const { data } = await apiClient.put<ApiSuccess<Category>>(`/categories/${id}`, payload);
  return data.data;
}

export async function deleteCategory(id: string): Promise<void> {
  await apiClient.delete(`/categories/${id}`);
}
