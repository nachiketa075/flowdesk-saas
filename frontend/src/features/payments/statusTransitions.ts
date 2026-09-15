import type { PaymentRecordStatus } from "@/types/payment";

export const PAYMENT_RECORD_STATUSES = ["PENDING", "COMPLETED", "FAILED", "REFUNDED"] as const;

const allowedStatuses: Record<PaymentRecordStatus, readonly PaymentRecordStatus[]> = {
  PENDING: ["PENDING", "COMPLETED", "FAILED"],
  FAILED: ["FAILED", "PENDING", "COMPLETED"],
  COMPLETED: ["COMPLETED", "REFUNDED"],
  REFUNDED: ["REFUNDED"],
};

export function getAllowedPaymentStatuses(currentStatus: PaymentRecordStatus) {
  return allowedStatuses[currentStatus];
}
