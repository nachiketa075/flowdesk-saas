import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import * as quotationsApi from "@/api/quotations";
import type { QuotationPayload, QuotationStatus } from "@/types/quotation";

export function useQuotations(params: quotationsApi.ListQuotationsParams) {
  return useQuery({
    queryKey: ["quotations", params],
    queryFn: () => quotationsApi.listQuotations(params),
    placeholderData: (prev) => prev,
  });
}

export function useQuotation(id: string | undefined) {
  return useQuery({
    queryKey: ["quotations", "detail", id],
    queryFn: () => quotationsApi.getQuotation(id!),
    enabled: Boolean(id),
  });
}

export function useCreateQuotation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: quotationsApi.createQuotation,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["quotations"] }),
  });
}

export function useUpdateQuotation() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<QuotationPayload> }) =>
      quotationsApi.updateQuotation(id, payload),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["quotations"] });
      queryClient.invalidateQueries({ queryKey: ["quotations", "detail", variables.id] });
    },
  });
}

export function useUpdateQuotationStatus() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: QuotationStatus }) =>
      quotationsApi.updateQuotationStatus(id, status),
    onSuccess: (_data, variables) => {
      queryClient.invalidateQueries({ queryKey: ["quotations"] });
      queryClient.invalidateQueries({ queryKey: ["quotations", "detail", variables.id] });
    },
  });
}

export function useConvertQuotationToOrder() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: quotationsApi.convertQuotationToOrder,
    onSuccess: (_order, id) => {
      queryClient.invalidateQueries({ queryKey: ["quotations"] });
      queryClient.invalidateQueries({ queryKey: ["quotations", "detail", id] });
      queryClient.invalidateQueries({ queryKey: ["orders"] });
    },
  });
}
