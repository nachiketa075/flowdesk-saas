import { apiClient } from "./client";
import type { ExportableReport, ReportData, ReportEnvelope, ReportGroup, ReportPreset, ReportTab } from "@/types/report";

export interface ReportFilters {
  preset: ReportPreset;
  group: ReportGroup;
  startDate?: string;
  endDate?: string;
  paymentStatus?: string;
  paymentMethod?: string;
  invoiceStatus?: string;
  orderStatus?: string;
  customerId?: string;
  categoryId?: string;
  supplierId?: string;
  productSort?: "units_sold" | "revenue" | "order_count";
  customerSort?: "value" | "frequency" | "outstanding";
  sortOrder?: "asc" | "desc";
}

function params(filters: ReportFilters, page: number, report?: ReportTab) {
  return {
    preset: filters.preset,
    group: filters.group,
    start_date: filters.startDate || undefined,
    end_date: filters.endDate || undefined,
    payment_status: filters.paymentStatus || undefined,
    payment_method: filters.paymentMethod || undefined,
    invoice_status: filters.invoiceStatus || undefined,
    order_status: filters.orderStatus || undefined,
    customer_id: filters.customerId || undefined,
    category_id: filters.categoryId || undefined,
    supplier_id: filters.supplierId || undefined,
    sort_by: report === "products" ? filters.productSort : report === "customers" ? filters.customerSort : undefined,
    sort_order: report === "products" || report === "customers" ? filters.sortOrder : undefined,
    page,
    page_size: 20,
  };
}

export async function getReport(tab: ReportTab, filters: ReportFilters, page = 1): Promise<ReportEnvelope<ReportData>> {
  const { data } = await apiClient.get<ReportEnvelope<ReportData>>(`/reports/${tab}`, { params: params(filters, page, tab) });
  return data;
}

export async function downloadReportCsv(report: ExportableReport, filters: ReportFilters): Promise<void> {
  const response = await apiClient.get<Blob>(`/reports/export/${report}`, {
    params: params(filters, 1, report),
    responseType: "blob",
  });
  const disposition = response.headers["content-disposition"] as string | undefined;
  const filename = disposition?.match(/filename="?([^";]+)"?/)?.[1] ?? `businessos-${report}.csv`;
  const url = URL.createObjectURL(response.data);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = filename;
  anchor.click();
  URL.revokeObjectURL(url);
}
