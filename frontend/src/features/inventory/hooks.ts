import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import * as inventoryApi from "@/api/inventory";

export function useInventoryTransactions(params: inventoryApi.ListInventoryParams) {
  return useQuery({
    queryKey: ["inventory", params],
    queryFn: () => inventoryApi.listInventoryTransactions(params),
    placeholderData: (prev) => prev,
  });
}

export function useProductTransactions(productId: string | undefined, params: { page: number; pageSize?: number }) {
  return useQuery({
    queryKey: ["inventory", "product", productId, params],
    queryFn: () => inventoryApi.listProductTransactions(productId!, params),
    enabled: Boolean(productId),
    placeholderData: (prev) => prev,
  });
}

export function useAdjustInventory() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: inventoryApi.adjustInventory,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
    },
  });
}
