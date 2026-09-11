import { apiClient } from "./client";
import type { ApiSuccess, PaginationMeta } from "@/types/api";
import type { AuditLog } from "@/types/auditLog";

export interface ListAuditLogsParams {
  page: number;
  pageSize?: number;
  action?: string;
  entityType?: string;
  dateFrom?: string;
  dateTo?: string;
}

export async function listAuditLogs(params: ListAuditLogsParams): Promise<{ items: AuditLog[]; meta: PaginationMeta }> {
  const { data } = await apiClient.get<ApiSuccess<AuditLog[]>>("/audit-logs", {
    params: {
      page: params.page,
      page_size: params.pageSize ?? 20,
      action: params.action || undefined,
      entity_type: params.entityType || undefined,
      date_from: params.dateFrom || undefined,
      date_to: params.dateTo || undefined,
    },
  });
  return { items: data.data, meta: data.meta! };
}
