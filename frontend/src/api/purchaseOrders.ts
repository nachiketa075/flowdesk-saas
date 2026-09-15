import { apiClient } from "./client";
import type { ApiSuccess, PaginationMeta } from "@/types/api";
import type {
  PurchaseOrder,
  PurchaseOrderPayload,
  PurchaseOrderStatus,
  PurchaseOrderSummary,
  ReceiveGoodsPayload,
} from "@/types/purchaseOrder";

export interface ListPurchaseOrdersParams {
  page: number;
  pageSize?: number;
  search?: string;
  status?: PurchaseOrderStatus;
  supplierId?: string;
}

export async function listPurchaseOrders(
  params: ListPurchaseOrdersParams,
): Promise<{ items: PurchaseOrderSummary[]; meta: PaginationMeta }> {
  const { data } = await apiClient.get<ApiSuccess<PurchaseOrderSummary[]>>("/purchase-orders", {
    params: {
      page: params.page,
      page_size: params.pageSize ?? 20,
      search: params.search || undefined,
      status: params.status || undefined,
      supplier_id: params.supplierId || undefined,
    },
  });
  return { items: data.data, meta: data.meta! };
}

export async function getPurchaseOrder(id: string): Promise<PurchaseOrder> {
  const { data } = await apiClient.get<ApiSuccess<PurchaseOrder>>(`/purchase-orders/${id}`);
  return data.data;
}

export async function createPurchaseOrder(payload: PurchaseOrderPayload): Promise<PurchaseOrder> {
  const { data } = await apiClient.post<ApiSuccess<PurchaseOrder>>("/purchase-orders", payload);
  return data.data;
}

export async function updatePurchaseOrder(id: string, payload: Partial<PurchaseOrderPayload>): Promise<PurchaseOrder> {
  const { data } = await apiClient.patch<ApiSuccess<PurchaseOrder>>(`/purchase-orders/${id}`, payload);
  return data.data;
}

export async function markPurchaseOrderOrdered(id: string): Promise<PurchaseOrder> {
  const { data } = await apiClient.post<ApiSuccess<PurchaseOrder>>(`/purchase-orders/${id}/order`);
  return data.data;
}

export async function receivePurchaseOrderGoods(id: string, payload: ReceiveGoodsPayload): Promise<PurchaseOrder> {
  const { data } = await apiClient.post<ApiSuccess<PurchaseOrder>>(`/purchase-orders/${id}/receive`, payload);
  return data.data;
}

export async function cancelPurchaseOrder(id: string): Promise<PurchaseOrder> {
  const { data } = await apiClient.post<ApiSuccess<PurchaseOrder>>(`/purchase-orders/${id}/cancel`);
  return data.data;
}

export async function downloadPurchaseOrderPdf(id: string, poNumber: string): Promise<void> {
  const response = await apiClient.get<Blob>(`/purchase-orders/${id}/pdf`, { responseType: "blob" });
  const url = URL.createObjectURL(response.data);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${poNumber}.pdf`;
  anchor.click();
  URL.revokeObjectURL(url);
}
