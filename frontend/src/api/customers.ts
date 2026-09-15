import { apiClient } from "./client";
import type { ApiSuccess, PaginationMeta } from "@/types/api";
import type { Customer, CustomerFinancialSummary, CustomerPayload, CustomerStatement } from "@/types/customer";
import type { OrderSummary } from "@/types/order";

export interface ListCustomersParams {
  page: number;
  pageSize?: number;
  search?: string;
  sortBy?: "name" | "created_at" | "company";
  sortDir?: "asc" | "desc";
}

export async function listCustomers(params: ListCustomersParams): Promise<{ items: Customer[]; meta: PaginationMeta }> {
  const { data } = await apiClient.get<ApiSuccess<Customer[]>>("/customers", {
    params: {
      page: params.page,
      page_size: params.pageSize ?? 20,
      search: params.search || undefined,
      sort_by: params.sortBy,
      sort_dir: params.sortDir,
    },
  });
  return { items: data.data, meta: data.meta! };
}

export async function getCustomer(id: string): Promise<Customer> {
  const { data } = await apiClient.get<ApiSuccess<Customer>>(`/customers/${id}`);
  return data.data;
}

export async function getCustomerSummary(id: string): Promise<CustomerFinancialSummary> {
  const { data } = await apiClient.get<ApiSuccess<CustomerFinancialSummary>>(`/customers/${id}/summary`);
  return data.data;
}

export async function getCustomerOrders(id: string, page: number): Promise<{ items: OrderSummary[]; meta: PaginationMeta }> {
  const { data } = await apiClient.get<ApiSuccess<OrderSummary[]>>(`/customers/${id}/orders`, { params: { page, page_size: 10 } });
  return { items: data.data, meta: data.meta! };
}

export async function getCustomerStatement(id: string, page: number, pageSize = 20): Promise<{ statement: CustomerStatement; meta: PaginationMeta }> {
  const { data } = await apiClient.get<ApiSuccess<CustomerStatement>>(`/customers/${id}/statement`, {
    params: { page, page_size: pageSize },
  });
  return { statement: data.data, meta: data.meta! };
}

export async function downloadCustomerStatementPdf(id: string, customerName: string): Promise<void> {
  const response = await apiClient.get<Blob>(`/customers/${id}/statement/pdf`, { responseType: "blob" });
  const url = URL.createObjectURL(response.data);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `statement-${customerName.replace(/\s+/g, "-")}.pdf`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export async function createCustomer(payload: CustomerPayload): Promise<Customer> {
  const { data } = await apiClient.post<ApiSuccess<Customer>>("/customers", payload);
  return data.data;
}

export async function updateCustomer(id: string, payload: Partial<CustomerPayload>): Promise<Customer> {
  const { data } = await apiClient.put<ApiSuccess<Customer>>(`/customers/${id}`, payload);
  return data.data;
}

export async function deleteCustomer(id: string): Promise<void> {
  await apiClient.delete(`/customers/${id}`);
}
