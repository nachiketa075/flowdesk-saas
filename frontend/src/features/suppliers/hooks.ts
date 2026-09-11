import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import * as suppliersApi from "@/api/suppliers";
import type { SupplierPayload } from "@/types/supplier";

export function useSuppliers(params: suppliersApi.ListSuppliersParams) {
  return useQuery({
    queryKey: ["suppliers", params],
    queryFn: () => suppliersApi.listSuppliers(params),
    placeholderData: (prev) => prev,
  });
}

export function useSupplier(id: string | undefined) {
  return useQuery({
    queryKey: ["suppliers", "detail", id],
    queryFn: () => suppliersApi.getSupplier(id!),
    enabled: Boolean(id),
  });
}

export function useCreateSupplier() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: suppliersApi.createSupplier,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["suppliers"] }),
  });
}

export function useUpdateSupplier() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<SupplierPayload> }) =>
      suppliersApi.updateSupplier(id, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["suppliers"] }),
  });
}

export function useDeleteSupplier() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: suppliersApi.deleteSupplier,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["suppliers"] }),
  });
}

export function useAllSuppliers(enabled = true) {
  return useQuery({
    queryKey: ["suppliers", "all"],
    queryFn: () => suppliersApi.listSuppliers({ page: 1, pageSize: 100 }),
    enabled,
  });
}
