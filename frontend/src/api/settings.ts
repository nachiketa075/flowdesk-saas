import { apiClient } from "./client";
import type { ApiSuccess } from "@/types/api";
import type { BusinessSettings, BusinessSettingsUpdate } from "@/types/settings";

export async function getSettings(): Promise<BusinessSettings> {
  const { data } = await apiClient.get<ApiSuccess<BusinessSettings>>("/settings");
  return data.data;
}

export async function updateSettings(payload: BusinessSettingsUpdate): Promise<BusinessSettings> {
  const { data } = await apiClient.patch<ApiSuccess<BusinessSettings>>("/settings", payload);
  return data.data;
}
