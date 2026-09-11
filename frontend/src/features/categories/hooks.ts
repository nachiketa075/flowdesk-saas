import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import * as categoriesApi from "@/api/categories";
import type { CategoryPayload } from "@/types/category";

export function useCategories(search?: string, enabled = true) {
  return useQuery({
    queryKey: ["categories", search],
    queryFn: () => categoriesApi.listCategories(search),
    placeholderData: (prev) => prev,
    enabled,
  });
}

export function useCreateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: categoriesApi.createCategory,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["categories"] }),
  });
}

export function useUpdateCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<CategoryPayload> }) =>
      categoriesApi.updateCategory(id, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["categories"] }),
  });
}

export function useDeleteCategory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: categoriesApi.deleteCategory,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["categories"] }),
  });
}
