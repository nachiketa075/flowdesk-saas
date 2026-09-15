import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { EditPaymentModal } from "./EditPaymentModal";
import { createPaymentEditSchema } from "./schemas";

const mutateAsync = vi.fn(); const success = vi.fn(); const toastError = vi.fn(); const usePayment = vi.fn();
vi.mock("./hooks", () => ({ usePayment: (...args: unknown[]) => usePayment(...args), useUpdatePayment: () => ({ mutateAsync, isPending: false }) }));
vi.mock("@/context/ToastContext", () => ({ useToast: () => ({ success, error: toastError }) }));
const payment = { id: "p1", invoice_id: null, order_id: "o1", order_number: "ORD-1", customer_id: "c1", customer_name: "Ada", amount: "50.00", method: "CASH" as const, status: "PENDING" as const, reference_number: "REF-1", paid_at: "2026-01-01", created_at: "2026-01-01" };
const withStatus = (status: "PENDING" | "FAILED" | "COMPLETED" | "REFUNDED") => ({ ...payment, status });
const optionValues = () => screen.getAllByRole("option").map((option) => (option as HTMLOptionElement).value);

describe("EditPaymentModal", () => {
  beforeEach(() => { vi.clearAllMocks(); usePayment.mockReturnValue({ data: undefined, isError: false }); mutateAsync.mockResolvedValue({ ...payment, status: "COMPLETED" }); });
  it.each([
    ["PENDING", ["PENDING", "COMPLETED", "FAILED"]],
    ["FAILED", ["FAILED", "PENDING", "COMPLETED"]],
    ["COMPLETED", ["COMPLETED", "REFUNDED"]],
    ["REFUNDED", ["REFUNDED"]],
  ] as const)("shows only allowed %s status options", (status, expected) => { render(<EditPaymentModal payment={withStatus(status)} isOpen onClose={vi.fn()} />); expect(optionValues()).toEqual(expected); });
  it("rejects an injected invalid transition during validation", () => { expect(createPaymentEditSchema("PENDING").safeParse({ status: "REFUNDED", reference_number: "REF-1" }).success).toBe(false); });
  it("uses row values immediately and disables unchanged save", () => { render(<EditPaymentModal payment={payment} isOpen onClose={vi.fn()} />); expect(usePayment).toHaveBeenCalledWith("p1"); expect(screen.getByDisplayValue("Pending")).toBeInTheDocument(); expect(screen.getByDisplayValue("REF-1")).toBeInTheDocument(); expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled(); expect(screen.queryByLabelText("Amount")).not.toBeInTheDocument(); });
  it("sends only changed backend-supported fields and closes", async () => { const close = vi.fn(); const user = userEvent.setup(); render(<EditPaymentModal payment={payment} isOpen onClose={close} />); await user.selectOptions(screen.getByLabelText("Status"), "COMPLETED"); await user.click(screen.getByRole("button", { name: "Save changes" })); await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ id: "p1", payload: { status: "COMPLETED" } })); expect(success).toHaveBeenCalledWith("Payment updated"); expect(close).toHaveBeenCalled(); });
  it("supports reference removal with null semantics", async () => { const user = userEvent.setup(); render(<EditPaymentModal payment={payment} isOpen onClose={vi.fn()} />); await user.clear(screen.getByLabelText("Reference number")); await user.click(screen.getByRole("button", { name: "Save changes" })); await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ id: "p1", payload: { reference_number: null } })); });
  it("returns to clean when a value is restored", async () => { const user = userEvent.setup(); render(<EditPaymentModal payment={payment} isOpen onClose={vi.fn()} />); await user.selectOptions(screen.getByLabelText("Status"), "FAILED"); expect(screen.getByRole("button", { name: "Save changes" })).toBeEnabled(); await user.selectOptions(screen.getByLabelText("Status"), "PENDING"); expect(screen.getByRole("button", { name: "Save changes" })).toBeDisabled(); });
  it("preserves values and displays backend errors", async () => { mutateAsync.mockRejectedValue(new Error("Transition rejected")); const user = userEvent.setup(); render(<EditPaymentModal payment={payment} isOpen onClose={vi.fn()} />); await user.selectOptions(screen.getByLabelText("Status"), "FAILED"); await user.click(screen.getByRole("button", { name: "Save changes" })); expect(await screen.findByRole("alert")).toHaveTextContent("Transition rejected"); expect(screen.getByDisplayValue("Failed")).toBeInTheDocument(); });
  it("allows a reference-only update for a terminal refunded payment", async () => { const user = userEvent.setup(); render(<EditPaymentModal payment={withStatus("REFUNDED")} isOpen onClose={vi.fn()} />); expect(optionValues()).toEqual(["REFUNDED"]); await user.clear(screen.getByLabelText("Reference number")); await user.type(screen.getByLabelText("Reference number"), "REF-2"); await user.click(screen.getByRole("button", { name: "Save changes" })); await waitFor(() => expect(mutateAsync).toHaveBeenCalledWith({ id: "p1", payload: { reference_number: "REF-2" } })); });
  it("validates the backend reference limit", async () => { const user = userEvent.setup(); render(<EditPaymentModal payment={payment} isOpen onClose={vi.fn()} />); await user.clear(screen.getByLabelText("Reference number")); await user.type(screen.getByLabelText("Reference number"), "x".repeat(101)); await user.click(screen.getByRole("button", { name: "Save changes" })); expect(await screen.findByText("Must be 100 characters or fewer")).toBeInTheDocument(); expect(mutateAsync).not.toHaveBeenCalled(); });
  it("cancels without updating", async () => { const close = vi.fn(); render(<EditPaymentModal payment={payment} isOpen onClose={close} />); await userEvent.click(screen.getByRole("button", { name: "Cancel" })); expect(close).toHaveBeenCalled(); expect(mutateAsync).not.toHaveBeenCalled(); });
});
