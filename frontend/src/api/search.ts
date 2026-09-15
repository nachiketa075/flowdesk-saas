import { apiClient } from "./client";
import type { ApiSuccess } from "@/types/api";
import type { SearchResponse } from "@/types/search";

export async function globalSearch(query: string): Promise<SearchResponse> {
  const { data } = await apiClient.get<ApiSuccess<SearchResponse>>("/search", { params: { q: query } });
  return data.data;
}
