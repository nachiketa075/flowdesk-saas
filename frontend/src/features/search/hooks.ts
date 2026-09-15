import { useQuery } from "@tanstack/react-query";

import { globalSearch } from "@/api/search";

export const MIN_QUERY_LENGTH = 2;

export function useGlobalSearch(query: string) {
  const trimmed = query.trim();
  return useQuery({
    queryKey: ["search", trimmed],
    queryFn: () => globalSearch(trimmed),
    enabled: trimmed.length >= MIN_QUERY_LENGTH,
    placeholderData: (previous) => previous,
  });
}
