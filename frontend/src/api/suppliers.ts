import { apiClient } from "./client";
import type { ApiSuccess, PaginationMeta } from "@/types/api";
import type { Supplier, SupplierPayload } from "@/types/supplier";

export interface ListSuppliersParams {
  page: number;
  pageSize?: number;
  search?: string;
}

export async function listSuppliers(params: ListSuppliersParams): Promise<{ items: Supplier[]; meta: PaginationMeta }> {
  const { data } = await apiClient.get<ApiSuccess<Supplier[]>>("/suppliers", {
    params: { page: params.page, page_size: params.pageSize ?? 20, search: params.search || undefined },
  });
  return { items: data.data, meta: data.meta! };
}

export async function getSupplier(id: string): Promise<Supplier> {
  const { data } = await apiClient.get<ApiSuccess<Supplier>>(`/suppliers/${id}`);
  return data.data;
}

export async function createSupplier(payload: SupplierPayload): Promise<Supplier> {
  const { data } = await apiClient.post<ApiSuccess<Supplier>>("/suppliers", payload);
  return data.data;
}

export async function updateSupplier(id: string, payload: Partial<SupplierPayload>): Promise<Supplier> {
  const { data } = await apiClient.put<ApiSuccess<Supplier>>(`/suppliers/${id}`, payload);
  return data.data;
}

export async function deleteSupplier(id: string): Promise<void> {
  await apiClient.delete(`/suppliers/${id}`);
}
