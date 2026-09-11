import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import * as paymentsApi from "@/api/payments";
import type { PaymentUpdatePayload } from "@/types/payment";

export function usePayments(params: paymentsApi.ListPaymentsParams) {
  return useQuery({
    queryKey: ["payments", params],
    queryFn: () => paymentsApi.listPayments(params),
    placeholderData: (prev) => prev,
  });
}

export function usePayment(id: string | undefined) {
  return useQuery({
    queryKey: ["payments", "detail", id],
    queryFn: () => paymentsApi.getPayment(id!),
    enabled: Boolean(id),
  });
}

export function useCreatePayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: paymentsApi.createPayment,
    onSuccess: (payment) => {
      queryClient.invalidateQueries({ queryKey: ["payments"] });
      queryClient.invalidateQueries({ queryKey: ["orders", "detail", payment.order_id] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
    },
  });
}

export function useUpdatePayment() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: PaymentUpdatePayload }) =>
      paymentsApi.updatePayment(id, payload),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["payments"] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
    },
  });
}
