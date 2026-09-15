import { apiClient } from "./client";
import type { ApiSuccess } from "@/types/api";
import type { PincodeLookupResult } from "@/types/settings";

export async function lookupPincode(code: string): Promise<PincodeLookupResult> {
  const { data } = await apiClient.get<ApiSuccess<PincodeLookupResult>>(`/settings/pincode/${code}`);
  return data.data;
}
