import { apiClient } from "./client";
import type { ApiSuccess, PaginationMeta } from "@/types/api";
import type { Order } from "@/types/order";
import type { Quotation, QuotationPayload, QuotationStatus, QuotationSummary } from "@/types/quotation";

export interface ListQuotationsParams {
  page: number;
  pageSize?: number;
  search?: string;
  status?: QuotationStatus;
  customerId?: string;
}

export async function listQuotations(
  params: ListQuotationsParams,
): Promise<{ items: QuotationSummary[]; meta: PaginationMeta }> {
  const { data } = await apiClient.get<ApiSuccess<QuotationSummary[]>>("/quotations", {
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

export async function getQuotation(id: string): Promise<Quotation> {
  const { data } = await apiClient.get<ApiSuccess<Quotation>>(`/quotations/${id}`);
  return data.data;
}

export async function createQuotation(payload: QuotationPayload): Promise<Quotation> {
  const { data } = await apiClient.post<ApiSuccess<Quotation>>("/quotations", payload);
  return data.data;
}

export async function updateQuotation(id: string, payload: Partial<QuotationPayload>): Promise<Quotation> {
  const { data } = await apiClient.patch<ApiSuccess<Quotation>>(`/quotations/${id}`, payload);
  return data.data;
}

export async function updateQuotationStatus(id: string, status: QuotationStatus): Promise<Quotation> {
  const { data } = await apiClient.post<ApiSuccess<Quotation>>(`/quotations/${id}/status`, { status });
  return data.data;
}

export async function convertQuotationToOrder(id: string): Promise<Order> {
  const { data } = await apiClient.post<ApiSuccess<Order>>(`/quotations/${id}/convert-to-order`);
  return data.data;
}

export async function downloadQuotationPdf(id: string, quotationNumber: string): Promise<void> {
  const response = await apiClient.get<Blob>(`/quotations/${id}/pdf`, { responseType: "blob" });
  const url = URL.createObjectURL(response.data);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${quotationNumber}.pdf`;
  anchor.click();
  URL.revokeObjectURL(url);
}
