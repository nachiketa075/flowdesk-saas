import { useMutation, useQuery } from "@tanstack/react-query";

import * as reportsApi from "@/api/reports";
import type { ExportableReport, ReportTab } from "@/types/report";

export function useReport(tab: ReportTab, filters: reportsApi.ReportFilters, page: number) {
  const customRangeReady = filters.preset !== "custom" || Boolean(filters.startDate && filters.endDate);
  return useQuery({
    queryKey: ["reports", tab, filters, page],
    queryFn: () => reportsApi.getReport(tab, filters, page),
    enabled: customRangeReady,
  });
}

export function useExportReport() {
  return useMutation({
    mutationFn: ({ report, filters }: { report: ExportableReport; filters: reportsApi.ReportFilters }) =>
      reportsApi.downloadReportCsv(report, filters),
  });
}
