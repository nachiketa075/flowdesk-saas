import { apiClient } from "./client";
import type { ApiSuccess, PaginationMeta } from "@/types/api";
import type { Order, OrderPayload, OrderStatus, OrderSummary } from "@/types/order";

export interface ListOrdersParams {
  page: number;
  pageSize?: number;
  search?: string;
  status?: OrderStatus;
  customerId?: string;
}

export async function listOrders(params: ListOrdersParams): Promise<{ items: OrderSummary[]; meta: PaginationMeta }> {
  const { data } = await apiClient.get<ApiSuccess<OrderSummary[]>>("/orders", {
    params: {
      page: params.page,
      page_size: params.pageSize ?? 20,
      search: params.search || undefined,
      status: params.status || undefined,
      customer_id: params.customerId || undefined,
    },
  });
  return { items: data.data, meta: data.meta! };
}

export async function getOrder(id: string): Promise<Order> {
  const { data } = await apiClient.get<ApiSuccess<Order>>(`/orders/${id}`);
  return data.data;
}

export async function createOrder(payload: OrderPayload): Promise<Order> {
  const { data } = await apiClient.post<ApiSuccess<Order>>("/orders", payload);
  return data.data;
}

export async function updateOrder(id: string, payload: Partial<OrderPayload>): Promise<Order> {
  const { data } = await apiClient.put<ApiSuccess<Order>>(`/orders/${id}`, payload);
  return data.data;
}

export async function confirmOrder(id: string): Promise<Order> {
  const { data } = await apiClient.post<ApiSuccess<Order>>(`/orders/${id}/confirm`);
  return data.data;
}

export async function updateOrderStatus(id: string, status: OrderStatus): Promise<Order> {
  const { data } = await apiClient.patch<ApiSuccess<Order>>(`/orders/${id}/status`, { status });
  return data.data;
}
