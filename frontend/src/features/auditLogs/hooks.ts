import { useQuery } from "@tanstack/react-query";

import * as auditLogsApi from "@/api/auditLogs";
import type { ListAuditLogsParams } from "@/api/auditLogs";

export function useAuditLogs(params: ListAuditLogsParams) {
  return useQuery({
    queryKey: ["audit-logs", "list", params],
    queryFn: () => auditLogsApi.listAuditLogs(params),
  });
}
