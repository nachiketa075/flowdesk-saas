import { apiClient } from "./client";
import type { ApiSuccess, PaginationMeta } from "@/types/api";
import type { Payment, PaymentPayload, PaymentUpdatePayload } from "@/types/payment";

export interface ListPaymentsParams {
  page: number;
  pageSize?: number;
  orderId?: string;
  customerId?: string;
}

export async function listPayments(params: ListPaymentsParams): Promise<{ items: Payment[]; meta: PaginationMeta }> {
  const { data } = await apiClient.get<ApiSuccess<Payment[]>>("/payments", {
    params: {
      page: params.page,
      page_size: params.pageSize ?? 20,
      order_id: params.orderId || undefined,
      customer_id: params.customerId || undefined,
    },
  });
  return { items: data.data, meta: data.meta! };
}

export async function getPayment(id: string): Promise<Payment> {
  const { data } = await apiClient.get<ApiSuccess<Payment>>(`/payments/${id}`);
  return data.data;
}

export async function createPayment(payload: PaymentPayload): Promise<Payment> {
  const { data } = await apiClient.post<ApiSuccess<Payment>>("/payments", payload);
  return data.data;
}

export async function updatePayment(id: string, payload: PaymentUpdatePayload): Promise<Payment> {
  const { data } = await apiClient.put<ApiSuccess<Payment>>(`/payments/${id}`, payload);
  return data.data;
}
