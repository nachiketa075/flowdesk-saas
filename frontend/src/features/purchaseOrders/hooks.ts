import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import * as purchaseOrdersApi from "@/api/purchaseOrders";
import type { PurchaseOrderPayload, ReceiveGoodsPayload } from "@/types/purchaseOrder";

export function usePurchaseOrders(params: purchaseOrdersApi.ListPurchaseOrdersParams, enabled = true) {
  return useQuery({
    queryKey: ["purchaseOrders", params],
    queryFn: () => purchaseOrdersApi.listPurchaseOrders(params),
    placeholderData: (prev) => prev,
    enabled,
  });
}

export function usePurchaseOrder(id: string | undefined) {
  return useQuery({
    queryKey: ["purchaseOrders", "detail", id],
    queryFn: () => purchaseOrdersApi.getPurchaseOrder(id!),
    enabled: Boolean(id),
  });
}

export function useCreatePurchaseOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: purchaseOrdersApi.createPurchaseOrder,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["purchaseOrders"] }),
  });
}

export function useUpdatePurchaseOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<PurchaseOrderPayload> }) =>
      purchaseOrdersApi.updatePurchaseOrder(id, payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["purchaseOrders"] });
      queryClient.invalidateQueries({ queryKey: ["purchaseOrders", "detail", variables.id] });
    },
  });
}

export function useMarkPurchaseOrderOrdered() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: purchaseOrdersApi.markPurchaseOrderOrdered,
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: ["purchaseOrders"] });
      queryClient.invalidateQueries({ queryKey: ["purchaseOrders", "detail", id] });
    },
  });
}

export function useReceivePurchaseOrderGoods() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: ReceiveGoodsPayload }) =>
      purchaseOrdersApi.receivePurchaseOrderGoods(id, payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["purchaseOrders"] });
      queryClient.invalidateQueries({ queryKey: ["purchaseOrders", "detail", variables.id] });
      queryClient.invalidateQueries({ queryKey: ["products"] });
      queryClient.invalidateQueries({ queryKey: ["inventory"] });
    },
  });
}

export function useCancelPurchaseOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: purchaseOrdersApi.cancelPurchaseOrder,
    onSuccess: (_data, id) => {
      queryClient.invalidateQueries({ queryKey: ["purchaseOrders"] });
      queryClient.invalidateQueries({ queryKey: ["purchaseOrders", "detail", id] });
    },
  });
}
