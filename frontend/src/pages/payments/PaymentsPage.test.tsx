import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { PaymentsPage } from "./PaymentsPage";

const hasPermission = vi.fn(); const usePayments = vi.fn();
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ hasPermission }) }));
vi.mock("@/features/payments/hooks", () => ({ usePayments: (...args: unknown[]) => usePayments(...args) }));
vi.mock("@/features/payments/EditPaymentModal", () => ({ EditPaymentModal: () => null }));
const statuses = ["PENDING", "COMPLETED", "FAILED", "REFUNDED"] as const;
describe("PaymentsPage edit actions", () => {
  beforeEach(() => { hasPermission.mockReturnValue(true); usePayments.mockReturnValue({ data: { items: statuses.map((status, index) => ({ id: `p${index}`, order_id: `o${index}`, order_number: `ORD-${index}`, customer_name: "Ada", amount: "10", method: "CASH", status, paid_at: "2026-01-01" })), meta: { page: 1, page_size: 20, total: 4, total_pages: 1 } }, isLoading: false }); });
  it("shows accessible Edit actions for every backend-editable status when permitted", () => { render(<MemoryRouter><PaymentsPage /></MemoryRouter>); for (let index = 0; index < 4; index++) expect(screen.getByRole("button", { name: `Edit payment for ORD-${index}` })).toBeInTheDocument(); });
  it("hides Edit without payments:update", () => { hasPermission.mockReturnValue(false); render(<MemoryRouter><PaymentsPage /></MemoryRouter>); expect(screen.queryByRole("button", { name: /Edit payment/ })).not.toBeInTheDocument(); });
});
