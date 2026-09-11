import { apiClient } from "./client";
import type { ApiSuccess, PaginationMeta } from "@/types/api";
import type { Product, ProductPayload, ProductStatus } from "@/types/product";

export interface ListProductsParams {
  page: number;
  pageSize?: number;
  search?: string;
  categoryId?: string;
  supplierId?: string;
  status?: ProductStatus;
  lowStockOnly?: boolean;
  sortBy?: "name" | "sku" | "selling_price" | "current_stock" | "created_at";
  sortDir?: "asc" | "desc";
}

export async function listProducts(params: ListProductsParams): Promise<{ items: Product[]; meta: PaginationMeta }> {
  const { data } = await apiClient.get<ApiSuccess<Product[]>>("/products", {
    params: {
      page: params.page,
      page_size: params.pageSize ?? 20,
      search: params.search || undefined,
      category_id: params.categoryId || undefined,
      supplier_id: params.supplierId || undefined,
      status: params.status || undefined,
      low_stock_only: params.lowStockOnly || undefined,
      sort_by: params.sortBy,
      sort_dir: params.sortDir,
    },
  });
  return { items: data.data, meta: data.meta! };
}

export async function getProduct(id: string): Promise<Product> {
  const { data } = await apiClient.get<ApiSuccess<Product>>(`/products/${id}`);
  return data.data;
}

export async function createProduct(payload: ProductPayload): Promise<Product> {
  const { data } = await apiClient.post<ApiSuccess<Product>>("/products", payload);
  return data.data;
}

export async function updateProduct(id: string, payload: Partial<ProductPayload>): Promise<Product> {
  const { data } = await apiClient.put<ApiSuccess<Product>>(`/products/${id}`, payload);
  return data.data;
}

export async function deleteProduct(id: string): Promise<void> {
  await apiClient.delete(`/products/${id}`);
}
