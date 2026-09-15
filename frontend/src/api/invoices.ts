import { apiClient } from "./client";
import type { ApiSuccess, PaginationMeta } from "@/types/api";
import type { Invoice, InvoiceStatus, InvoiceSummary, InvoiceUpdatePayload } from "@/types/invoice";

export interface ListInvoicesParams {
  page: number;
  pageSize?: number;
  search?: string;
  status?: InvoiceStatus;
  customerId?: string;
  orderId?: string;
  dateFrom?: string;
  dateTo?: string;
  sortBy?: "invoice_date" | "due_date" | "total" | "created_at";
  sortOrder?: "asc" | "desc";
}

export async function listInvoices(params: ListInvoicesParams): Promise<{ items: InvoiceSummary[]; meta: PaginationMeta }> {
  const { data } = await apiClient.get<ApiSuccess<InvoiceSummary[]>>("/invoices", {
    params: {
      page: params.page,
      page_size: params.pageSize ?? 20,
      search: params.search || undefined,
      status: params.status || undefined,
      customer_id: params.customerId || undefined,
      order_id: params.orderId || undefined,
      date_from: params.dateFrom || undefined,
      date_to: params.dateTo || undefined,
      sort_by: params.sortBy,
      sort_order: params.sortOrder,
    },
  });
  return { items: data.data, meta: data.meta! };
}

export async function getInvoice(id: string): Promise<Invoice> {
  const { data } = await apiClient.get<ApiSuccess<Invoice>>(`/invoices/${id}`);
  return data.data;
}

export async function generateInvoice(orderId: string): Promise<Invoice> {
  const { data } = await apiClient.post<ApiSuccess<Invoice>>(`/invoices/from-order/${orderId}`, {});
  return data.data;
}

export async function updateInvoice(id: string, payload: InvoiceUpdatePayload): Promise<Invoice> {
  const { data } = await apiClient.put<ApiSuccess<Invoice>>(`/invoices/${id}`, payload);
  return data.data;
}

export async function issueInvoice(id: string): Promise<Invoice> {
  const { data } = await apiClient.post<ApiSuccess<Invoice>>(`/invoices/${id}/issue`);
  return data.data;
}

export async function cancelInvoice(id: string): Promise<Invoice> {
  const { data } = await apiClient.post<ApiSuccess<Invoice>>(`/invoices/${id}/cancel`);
  return data.data;
}

export async function sendInvoiceEmail(id: string): Promise<Invoice> {
  const { data } = await apiClient.post<ApiSuccess<Invoice>>(`/invoices/${id}/send-email`);
  return data.data;
}

export async function downloadInvoicePdf(id: string, invoiceNumber: string): Promise<void> {
  const response = await apiClient.get<Blob>(`/invoices/${id}/pdf`, { responseType: "blob" });
  const url = URL.createObjectURL(response.data);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${invoiceNumber}.pdf`;
  anchor.click();
  URL.revokeObjectURL(url);
}
