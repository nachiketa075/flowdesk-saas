import { useState } from "react";
import { AlertCircle, Loader2, ScrollText } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Pagination } from "@/components/ui/Pagination";
import { Select } from "@/components/ui/Select";
import { TableSkeleton } from "@/components/ui/Skeleton";
import { AUDIT_ACTIONS, AUDIT_ENTITY_TYPES, auditActionVariant, humanizeAuditLabel } from "@/features/auditLogs/constants";
import { useAuditLogs } from "@/features/auditLogs/hooks";
import { getErrorMessage } from "@/utils/errors";
import type { AuditLog } from "@/types/auditLog";

const PAGE_SIZE = 20;

// date_from/date_to must be timezone-aware for the API. A plain <input type="date">
// gives "YYYY-MM-DD" in the user's local time, so anchor it to local
// start/end-of-day before converting to an ISO string with an offset.
function toStartOfDayIso(dateValue: string): string {
  const date = new Date(`${dateValue}T00:00:00`);
  return date.toISOString();
}

function toEndOfDayIso(dateValue: string): string {
  const date = new Date(`${dateValue}T23:59:59.999`);
  return date.toISOString();
}

function formatDetailValue(value: unknown): string {
  if (value === null || value === undefined) return "—";
  if (typeof value === "object") return JSON.stringify(value);
  return String(value);
}

function formatDetails(log: AuditLog): string | null {
  const value = log.new_value ?? log.old_value;
  if (!value || typeof value !== "object") return null;
  const entries = Object.entries(value).slice(0, 3);
  if (entries.length === 0) return null;
  return entries.map(([key, val]) => `${key}: ${formatDetailValue(val)}`).join(" · ");
}

export function AuditLogsPage() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState("");
  const [entityType, setEntityType] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");

  const { data, isLoading, isError, error, refetch, isFetching } = useAuditLogs({
    page,
    pageSize: PAGE_SIZE,
    action: action || undefined,
    entityType: entityType || undefined,
    dateFrom: dateFrom ? toStartOfDayIso(dateFrom) : undefined,
    dateTo: dateTo ? toEndOfDayIso(dateTo) : undefined,
  });

  const items = data?.items ?? [];
  const hasActiveFilters = Boolean(action || entityType || dateFrom || dateTo);

  function resetToFirstPage<T>(setter: (value: T) => void) {
    return (value: T) => {
      setter(value);
      setPage(1);
    };
  }

  return (
    <div>
      <div>
        <h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Audit Logs</h1>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          Track important activity across your business.
        </p>
      </div>

      <div className="mt-6 flex flex-wrap items-end gap-3">
        <Select
          label="Action"
          className="h-10 w-52"
          value={action}
          onChange={(event) => resetToFirstPage(setAction)(event.target.value)}
        >
          <option value="">All actions</option>
          {AUDIT_ACTIONS.map((value) => (
            <option key={value} value={value}>
              {humanizeAuditLabel(value)}
            </option>
          ))}
        </Select>
        <Select
          label="Entity"
          className="h-10 w-44"
          value={entityType}
          onChange={(event) => resetToFirstPage(setEntityType)(event.target.value)}
        >
          <option value="">All entities</option>
          {AUDIT_ENTITY_TYPES.map((value) => (
            <option key={value} value={value}>
              {humanizeAuditLabel(value)}
            </option>
          ))}
        </Select>
        <Input
          label="From"
          type="date"
          className="h-10 w-40"
          value={dateFrom}
          onChange={(event) => resetToFirstPage(setDateFrom)(event.target.value)}
        />
        <Input
          label="To"
          type="date"
          className="h-10 w-40"
          value={dateTo}
          onChange={(event) => resetToFirstPage(setDateTo)(event.target.value)}
        />
      </div>

      <Card className="mt-4 overflow-hidden">
        {isLoading ? (
          <TableSkeleton rows={8} cols={5} />
        ) : isError ? (
          <div className="flex flex-col items-center gap-2 px-6 py-16 text-center">
            <AlertCircle className="h-6 w-6 text-red-500" />
            <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">Couldn't load audit logs</p>
            <p className="max-w-xs text-sm text-gray-500 dark:text-gray-400">{getErrorMessage(error)}</p>
            <button
              type="button"
              onClick={() => refetch()}
              className="mt-2 flex items-center gap-1.5 rounded-lg border border-gray-200 px-3 py-1.5 text-sm font-medium text-gray-700 transition hover:bg-gray-50 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800"
            >
              {isFetching && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Retry
            </button>
          </div>
        ) : items.length === 0 ? (
          <EmptyState
            icon={ScrollText}
            title={hasActiveFilters ? "No matching activity" : "No activity yet"}
            description={
              hasActiveFilters
                ? "Try adjusting your filters."
                : "Actions your team takes across the business will show up here."
            }
          />
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                <tr>
                  <th className="px-5 py-3 font-medium">Time</th>
                  <th className="px-5 py-3 font-medium">User</th>
                  <th className="px-5 py-3 font-medium">Action</th>
                  <th className="px-5 py-3 font-medium">Entity</th>
                  <th className="px-5 py-3 font-medium">Details</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {items.map((log) => {
                  const details = formatDetails(log);
                  return (
                    <tr key={log.id}>
                      <td className="whitespace-nowrap px-5 py-3 text-gray-500 dark:text-gray-400">
                        {new Date(log.created_at).toLocaleString()}
                      </td>
                      <td className="px-5 py-3 text-gray-700 dark:text-gray-300">{log.user_email ?? "System"}</td>
                      <td className="px-5 py-3">
                        <Badge variant={auditActionVariant(log.action)}>{humanizeAuditLabel(log.action)}</Badge>
                      </td>
                      <td className="px-5 py-3">
                        <p className="text-gray-900 dark:text-gray-100">{humanizeAuditLabel(log.entity_type)}</p>
                        {log.entity_id && (
                          <p className="font-mono text-xs text-gray-400">{log.entity_id.slice(0, 8)}</p>
                        )}
                      </td>
                      <td className="max-w-xs truncate px-5 py-3 text-gray-500 dark:text-gray-400" title={details ?? undefined}>
                        {details ?? "—"}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {data && !isLoading && !isError && items.length > 0 && (
          <Pagination meta={data.meta} onPageChange={setPage} itemLabel="events" />
        )}
      </Card>
    </div>
  );
}
