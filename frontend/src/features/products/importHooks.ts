import { useMutation, useQueryClient } from "@tanstack/react-query";

import * as importApi from "@/api/productImports";

export function useSpreadsheetPreview() {
  return useMutation({ mutationFn: importApi.previewSpreadsheetImport });
}

export function useReceiptPreview() {
  return useMutation({ mutationFn: importApi.previewReceiptImport });
}

export function useConfirmImport() {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: importApi.confirmProductImport,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["products"] }),
  });
}
