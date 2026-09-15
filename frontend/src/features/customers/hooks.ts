import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import * as customersApi from "@/api/customers";
import type { CustomerPayload } from "@/types/customer";

export function useCustomers(params: customersApi.ListCustomersParams) {
  return useQuery({
    queryKey: ["customers", params],
    queryFn: () => customersApi.listCustomers(params),
    placeholderData: (prev) => prev,
  });
}

export function useCustomer(id: string | undefined) {
  return useQuery({
    queryKey: ["customers", "detail", id],
    queryFn: () => customersApi.getCustomer(id!),
    enabled: Boolean(id),
  });
}

export function useCustomerSummary(id: string | undefined) {
  return useQuery({ queryKey: ["customers", "summary", id], queryFn: () => customersApi.getCustomerSummary(id!), enabled: Boolean(id) });
}

export function useCustomerStatement(id: string | undefined, page: number) {
  return useQuery({
    queryKey: ["customers", "statement", id, page],
    queryFn: () => customersApi.getCustomerStatement(id!, page),
    enabled: Boolean(id),
    placeholderData: (previous) => previous,
  });
}

export function useCustomerOrders(id: string | undefined, page: number) {
  return useQuery({
    queryKey: ["customers", "orders", id, page], queryFn: () => customersApi.getCustomerOrders(id!, page),
    enabled: Boolean(id), placeholderData: (previous) => previous,
  });
}

export function useCreateCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: customersApi.createCustomer,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["customers"] }),
  });
}

export function useUpdateCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, payload }: { id: string; payload: Partial<CustomerPayload> }) =>
      customersApi.updateCustomer(id, payload),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["customers"] }),
  });
}

export function useDeleteCustomer() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: customersApi.deleteCustomer,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["customers"] }),
  });
}

export function useAllCustomers(enabled = true) {
  return useQuery({
    queryKey: ["customers", "all"],
    queryFn: () => customersApi.listCustomers({ page: 1, pageSize: 100 }),
    enabled,
  });
}
