import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";

import { Button } from "@/components/ui/Button";
import { ConfirmDialog } from "@/components/ui/ConfirmDialog";
import { Input } from "@/components/ui/Input";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/utils/errors";
import { useReceivePurchaseOrderGoods } from "./hooks";
import type { PurchaseOrder, ReceiveGoodsLine } from "@/types/purchaseOrder";

interface ReceiveGoodsModalProps {
  isOpen: boolean;
  onClose: () => void;
  purchaseOrder: PurchaseOrder | null;
}

type FormValues = { quantities: Record<string, number> };

export function ReceiveGoodsModal({ isOpen, onClose, purchaseOrder }: ReceiveGoodsModalProps) {
  const { success, error: toastError } = useToast();
  const receiveGoods = useReceivePurchaseOrderGoods();
  const [pendingLines, setPendingLines] = useState<ReceiveGoodsLine[] | null>(null);
  const [formError, setFormError] = useState<string | null>(null);

  const remainingItems = (purchaseOrder?.items ?? []).filter(
    (item) => item.quantity_ordered - item.quantity_received > 0,
  );

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<FormValues>({ defaultValues: { quantities: {} } });

  useEffect(() => {
    if (isOpen) {
      reset({ quantities: {} });
      setFormError(null);
      setPendingLines(null);
    }
  }, [isOpen, reset]);

  const close = () => {
    setPendingLines(null);
    setFormError(null);
    onClose();
  };

  const onReview = (values: FormValues) => {
    const lines: ReceiveGoodsLine[] = Object.entries(values.quantities)
      .map(([item_id, quantity]) => ({ item_id, quantity: Number(quantity) || 0 }))
      .filter((line) => line.quantity > 0);

    if (lines.length === 0) {
      setFormError("Enter a quantity for at least one item.");
      return;
    }
    setFormError(null);
    setPendingLines(lines);
  };

  const handleConfirm = async () => {
    if (!purchaseOrder || !pendingLines) return;
    try {
      await receiveGoods.mutateAsync({ id: purchaseOrder.id, payload: { items: pendingLines } });
      success("Goods received", "Inventory has been updated.");
      close();
    } catch (error) {
      setPendingLines(null);
      toastError("Could not receive goods", getErrorMessage(error));
    }
  };

  if (!purchaseOrder) return null;

  return (
    <>
      <Modal isOpen={isOpen && pendingLines === null} onClose={close} title="Receive goods" maxWidth="max-w-2xl">
        {remainingItems.length === 0 ? (
          <p className="text-sm text-gray-500 dark:text-gray-400">
            Every item on this purchase order has already been fully received.
          </p>
        ) : (
          <form onSubmit={handleSubmit(onReview)} className="flex flex-col gap-4" noValidate>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead className="border-b border-gray-100 text-xs uppercase tracking-wide text-gray-500 dark:border-gray-800 dark:text-gray-400">
                  <tr>
                    <th className="py-2 pr-3 font-medium">Product</th>
                    <th className="py-2 pr-3 font-medium">Ordered</th>
                    <th className="py-2 pr-3 font-medium">Already received</th>
                    <th className="py-2 pr-3 font-medium">Remaining</th>
                    <th className="py-2 font-medium">Receive now</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                  {remainingItems.map((item) => {
                    const remaining = item.quantity_ordered - item.quantity_received;
                    return (
                      <tr key={item.id}>
                        <td className="py-2 pr-3">
                          <p className="font-medium text-gray-900 dark:text-gray-100">{item.product_name}</p>
                          <p className="text-xs text-gray-400">{item.sku}</p>
                        </td>
                        <td className="py-2 pr-3 text-gray-600 dark:text-gray-300">{item.quantity_ordered}</td>
                        <td className="py-2 pr-3 text-gray-600 dark:text-gray-300">{item.quantity_received}</td>
                        <td className="py-2 pr-3 text-gray-600 dark:text-gray-300">{remaining}</td>
                        <td className="py-2">
                          <Input
                            aria-label={`Receive now for ${item.product_name}`}
                            type="number"
                            min={0}
                            max={remaining}
                            defaultValue={0}
                            className="w-24"
                            error={errors.quantities?.[item.id]?.message}
                            {...register(`quantities.${item.id}`, {
                              valueAsNumber: true,
                              validate: (value) => {
                                if (value === undefined || Number.isNaN(value) || value === 0) return true;
                                if (value < 0) return "Must be 0 or more";
                                if (value > remaining) return `Only ${remaining} remaining`;
                                return true;
                              },
                            })}
                          />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {formError && <p className="text-sm text-red-600 dark:text-red-400">{formError}</p>}

            <div className="mt-2 flex justify-end gap-3">
              <Button type="button" variant="outline" onClick={close}>
                Cancel
              </Button>
              <Button type="submit">Review &amp; receive</Button>
            </div>
          </form>
        )}
      </Modal>

      <ConfirmDialog
        isOpen={pendingLines !== null}
        onClose={() => setPendingLines(null)}
        onConfirm={handleConfirm}
        title="Receive these quantities?"
        description="Receiving these quantities will increase inventory."
        confirmLabel="Receive goods"
        danger={false}
      />
    </>
  );
}
