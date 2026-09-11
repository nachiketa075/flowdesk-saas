import { apiClient } from "./client";
import type { ApiSuccess, PaginationMeta } from "@/types/api";
import type { InventoryAdjustmentPayload, InventoryTransaction } from "@/types/inventory";

export interface ListInventoryParams {
  page: number;
  pageSize?: number;
  productId?: string;
}

export async function listInventoryTransactions(
  params: ListInventoryParams,
): Promise<{ items: InventoryTransaction[]; meta: PaginationMeta }> {
  const { data } = await apiClient.get<ApiSuccess<InventoryTransaction[]>>("/inventory", {
    params: {
      page: params.page,
      page_size: params.pageSize ?? 20,
      product_id: params.productId || undefined,
    },
  });
  return { items: data.data, meta: data.meta! };
}

export async function listProductTransactions(
  productId: string,
  params: { page: number; pageSize?: number },
): Promise<{ items: InventoryTransaction[]; meta: PaginationMeta }> {
  const { data } = await apiClient.get<ApiSuccess<InventoryTransaction[]>>(
    `/inventory/products/${productId}/transactions`,
    { params: { page: params.page, page_size: params.pageSize ?? 20 } },
  );
  return { items: data.data, meta: data.meta! };
}

export async function adjustInventory(payload: InventoryAdjustmentPayload): Promise<InventoryTransaction> {
  const { data } = await apiClient.post<ApiSuccess<InventoryTransaction>>("/inventory", payload);
  return data.data;
}
