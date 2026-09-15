import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as settingsApi from "@/api/settings";
import { lookupPincode } from "@/api/pincode";

export function useBusinessSettings() {
  return useQuery({ queryKey: ["settings"], queryFn: settingsApi.getSettings });
}

export function useUpdateBusinessSettings() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: settingsApi.updateSettings,
    onSuccess: (settings) => queryClient.setQueryData(["settings"], settings),
  });
}

export function usePincodeLookup() {
  return useMutation({ mutationFn: lookupPincode });
}
