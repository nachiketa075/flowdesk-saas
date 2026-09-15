import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import * as invoicesApi from "@/api/invoices";
import type { InvoiceUpdatePayload } from "@/types/invoice";

export function useInvoices(params: invoicesApi.ListInvoicesParams, enabled = true) {
  return useQuery({
    queryKey: ["invoices", params],
    queryFn: () => invoicesApi.listInvoices(params),
    placeholderData: (previous) => previous,
    enabled,
  });
}

export function useInvoice(id: string | undefined) {
  return useQuery({
    queryKey: ["invoices", "detail", id],
    queryFn: () => invoicesApi.getInvoice(id!),
    enabled: Boolean(id),
  });
}

export function useGenerateInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: invoicesApi.generateInvoice,
    onSuccess: (invoice) => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["orders", "detail", invoice.order_id] });
    },
  });
}

export function useUpdateInvoice() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: InvoiceUpdatePayload }) => invoicesApi.updateInvoice(id, payload),
    onSuccess: (invoice) => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.setQueryData(["invoices", "detail", invoice.id], invoice);
    },
  });
}

function useInvoiceAction(action: (id: string) => Promise<unknown>) {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: action,
    onSuccess: (_invoice, id) => {
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["invoices", "detail", id] });
    },
  });
}

export function useIssueInvoice() {
  return useInvoiceAction(invoicesApi.issueInvoice);
}

export function useCancelInvoice() {
  return useInvoiceAction(invoicesApi.cancelInvoice);
}

export function useSendInvoiceEmail() {
  return useInvoiceAction(invoicesApi.sendInvoiceEmail);
}
