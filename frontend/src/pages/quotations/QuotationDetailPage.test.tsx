import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { QuotationDetailPage } from "./QuotationDetailPage";

const useQuotationMock = vi.fn();
const updateStatusMock = vi.fn();
const convertMock = vi.fn();
const hasPermissionMock = vi.fn();
const downloadPdfMock = vi.fn();

vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ hasPermission: hasPermissionMock }) }));
vi.mock("@/context/ToastContext", () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }) }));
vi.mock("@/features/quotations/hooks", () => ({
  useQuotation: (...args: unknown[]) => useQuotationMock(...args),
  useUpdateQuotationStatus: () => ({ mutateAsync: updateStatusMock, isPending: false }),
  useConvertQuotationToOrder: () => ({ mutateAsync: convertMock, isPending: false }),
}));
vi.mock("@/features/quotations/QuotationFormModal", () => ({ QuotationFormModal: () => null }));
vi.mock("@/api/quotations", () => ({ downloadQuotationPdf: (...args: unknown[]) => downloadPdfMock(...args) }));

function makeQuotation(overrides: Partial<Record<string, unknown>> = {}) {
  return {
    id: "quotation-1",
    quotation_number: "QUO-2026-000001",
    customer_id: "customer-1",
    customer_name: "Acme Retail",
    status: "DRAFT",
    issue_date: "2026-09-01",
    valid_until: "2026-09-15",
    subtotal: "500.00",
    discount: "0.00",
    tax: "0.00",
    total: "500.00",
    currency: "USD",
    notes: null,
    converted_order_id: null,
    items: [
      { id: "item-1", product_id: "product-1", product_name: "Widget", sku: "SKU-1", quantity: 1, unit_price: "500.00", discount: "0.00", tax: "0.00", line_total: "500.00" },
    ],
    created_at: "2026-09-01T10:00:00Z",
    updated_at: "2026-09-01T10:00:00Z",
    ...overrides,
  };
}

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/quotations/quotation-1"]}>
      <Routes>
        <Route path="/quotations/:quotationId" element={<QuotationDetailPage />} />
        <Route path="/orders/:orderId" element={<div>Order destination</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("QuotationDetailPage", () => {
  beforeEach(() => {
    useQuotationMock.mockReset();
    updateStatusMock.mockReset();
    convertMock.mockReset();
    hasPermissionMock.mockReset();
    downloadPdfMock.mockReset();
    hasPermissionMock.mockReturnValue(true);
    downloadPdfMock.mockResolvedValue(undefined);
  });

  it("renders quotation details and line items", () => {
    useQuotationMock.mockReturnValue({ data: makeQuotation(), isLoading: false, isError: false });
    renderPage();

    expect(screen.getByText("QUO-2026-000001")).toBeInTheDocument();
    expect(screen.getByText("Acme Retail")).toBeInTheDocument();
    expect(screen.getByText("Widget")).toBeInTheDocument();
    expect(screen.getByText("DRAFT")).toBeInTheDocument();
  });

  it("shows a loading skeleton while fetching", () => {
    useQuotationMock.mockReturnValue({ data: undefined, isLoading: true, isError: false });
    const { container } = renderPage();
    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
  });

  it("shows an error state with retry", async () => {
    const refetch = vi.fn();
    useQuotationMock.mockReturnValue({ data: undefined, isLoading: false, isError: true, error: new Error("boom"), refetch });
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByText(/could not load quotation/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /retry/i }));
    expect(refetch).toHaveBeenCalled();
  });

  it("shows Edit and Mark as sent for a DRAFT quotation, but no Convert action", () => {
    useQuotationMock.mockReturnValue({ data: makeQuotation({ status: "DRAFT" }), isLoading: false, isError: false });
    renderPage();

    expect(screen.getByRole("button", { name: /edit/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /mark as sent/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /convert to order/i })).not.toBeInTheDocument();
  });

  it("shows Accept/Reject/Expire for a SENT quotation, but no Edit action", () => {
    useQuotationMock.mockReturnValue({ data: makeQuotation({ status: "SENT" }), isLoading: false, isError: false });
    renderPage();

    expect(screen.getByRole("button", { name: /^accept$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^reject$/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /mark expired/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^edit$/i })).not.toBeInTheDocument();
  });

  it("shows only Convert to order and Reject/Expire for an ACCEPTED quotation", () => {
    useQuotationMock.mockReturnValue({ data: makeQuotation({ status: "ACCEPTED" }), isLoading: false, isError: false });
    renderPage();

    expect(screen.getByRole("button", { name: /convert to order/i })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /^reject$/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^accept$/i })).not.toBeInTheDocument();
  });

  it("shows no status actions for a REJECTED (terminal) quotation", () => {
    useQuotationMock.mockReturnValue({ data: makeQuotation({ status: "REJECTED" }), isLoading: false, isError: false });
    renderPage();

    expect(screen.queryByRole("button", { name: /^accept$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^reject$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /convert to order/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^edit$/i })).not.toBeInTheDocument();
  });

  it("links to the created order for a CONVERTED quotation and hides all status actions", () => {
    useQuotationMock.mockReturnValue({
      data: makeQuotation({ status: "CONVERTED", converted_order_id: "order-9" }),
      isLoading: false,
      isError: false,
    });
    renderPage();

    expect(screen.getByRole("button", { name: /view order/i })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /convert to order/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^edit$/i })).not.toBeInTheDocument();
  });

  it("hides all mutating actions when the user lacks permission", () => {
    hasPermissionMock.mockReturnValue(false);
    useQuotationMock.mockReturnValue({ data: makeQuotation({ status: "ACCEPTED" }), isLoading: false, isError: false });
    renderPage();

    expect(screen.queryByRole("button", { name: /convert to order/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^reject$/i })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /^edit$/i })).not.toBeInTheDocument();
  });

  it("changes status after confirming a status action", async () => {
    updateStatusMock.mockResolvedValue(makeQuotation({ status: "SENT" }));
    useQuotationMock.mockReturnValue({ data: makeQuotation({ status: "DRAFT" }), isLoading: false, isError: false });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: /mark as sent/i }));
    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /mark as sent/i }));

    expect(updateStatusMock).toHaveBeenCalledWith({ id: "quotation-1", status: "SENT" });
  });

  it("requires confirmation before converting, then navigates to the new order", async () => {
    convertMock.mockResolvedValue({ id: "order-9", order_number: "ORD-2026-000009" });
    useQuotationMock.mockReturnValue({ data: makeQuotation({ status: "ACCEPTED" }), isLoading: false, isError: false });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: /convert to order/i }));
    expect(screen.getByText(/the quotation will become locked/i)).toBeInTheDocument();
    expect(convertMock).not.toHaveBeenCalled();

    const dialog = screen.getByRole("dialog");
    await user.click(within(dialog).getByRole("button", { name: /convert to order/i }));

    expect(convertMock).toHaveBeenCalledWith("quotation-1");
    expect(await screen.findByText("Order destination")).toBeInTheDocument();
  });

  it("downloads the PDF when the button is clicked", async () => {
    useQuotationMock.mockReturnValue({ data: makeQuotation(), isLoading: false, isError: false });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: /download pdf/i }));
    await waitFor(() => {
      expect(downloadPdfMock).toHaveBeenCalledWith("quotation-1", "QUO-2026-000001");
    });
  });
});
