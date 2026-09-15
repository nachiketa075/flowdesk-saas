import { apiClient } from "./client";
import type { ApiSuccess } from "@/types/api";
import type { DashboardSummary } from "@/types/dashboard";

export async function getDashboardSummary(): Promise<DashboardSummary> {
  const { data } = await apiClient.get<ApiSuccess<DashboardSummary>>("/dashboard/summary");
  return data.data;
}
