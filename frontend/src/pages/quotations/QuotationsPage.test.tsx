import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { QuotationsPage } from "./QuotationsPage";

const useQuotationsMock = vi.fn();
const hasPermissionMock = vi.fn();

vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ hasPermission: hasPermissionMock }) }));
vi.mock("@/features/quotations/hooks", () => ({ useQuotations: (...args: unknown[]) => useQuotationsMock(...args) }));
vi.mock("@/features/quotations/QuotationFormModal", () => ({ QuotationFormModal: () => null }));

const quotation = {
  id: "quotation-1",
  quotation_number: "QUO-2026-000001",
  customer_id: "customer-1",
  customer_name: "Acme Retail",
  status: "DRAFT",
  issue_date: "2026-09-01",
  valid_until: "2026-09-15",
  total: "500.00",
  currency: "USD",
  created_at: "2026-09-01T10:00:00Z",
};

describe("QuotationsPage", () => {
  beforeEach(() => {
    useQuotationsMock.mockReset();
    hasPermissionMock.mockReset();
    hasPermissionMock.mockReturnValue(true);
    useQuotationsMock.mockReturnValue({
      data: { items: [quotation], meta: { page: 1, page_size: 20, total: 1, total_pages: 1 } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
  });

  it("renders the quotation list with a link to the detail page", () => {
    render(<MemoryRouter><QuotationsPage /></MemoryRouter>);

    expect(screen.getByRole("link", { name: "QUO-2026-000001" })).toHaveAttribute("href", "/quotations/quotation-1");
    expect(screen.getByText("Acme Retail")).toBeInTheDocument();
    expect(screen.getByText("DRAFT")).toBeInTheDocument();
    expect(screen.getByText("$500.00")).toBeInTheDocument();
  });

  it("shows the New quotation button when permitted, and hides it otherwise", () => {
    const { rerender } = render(<MemoryRouter><QuotationsPage /></MemoryRouter>);
    expect(screen.getByRole("button", { name: /new quotation/i })).toBeInTheDocument();

    hasPermissionMock.mockReturnValue(false);
    rerender(<MemoryRouter><QuotationsPage /></MemoryRouter>);
    expect(screen.queryByRole("button", { name: /new quotation/i })).not.toBeInTheDocument();
  });

  it("passes search and status filters to the query", async () => {
    const user = userEvent.setup();
    render(<MemoryRouter><QuotationsPage /></MemoryRouter>);

    await user.type(screen.getByPlaceholderText(/search by quotation number/i), "Acme");
    await waitFor(() => {
      expect(useQuotationsMock.mock.calls.some(([params]) => params.search === "Acme")).toBe(true);
    });

    await user.selectOptions(screen.getByRole("combobox"), "SENT");
    await waitFor(() => {
      const latest = useQuotationsMock.mock.calls.at(-1)?.[0];
      expect(latest).toMatchObject({ page: 1, search: "Acme", status: "SENT" });
    });
  });

  it("shows a loading skeleton while fetching", () => {
    useQuotationsMock.mockReturnValue({ data: undefined, isLoading: true, isError: false, refetch: vi.fn() });
    const { container } = render(<MemoryRouter><QuotationsPage /></MemoryRouter>);
    expect(container.querySelector(".animate-pulse")).toBeInTheDocument();
  });

  it("shows a useful empty state when there are no quotations", () => {
    useQuotationsMock.mockReturnValue({
      data: { items: [], meta: { page: 1, page_size: 20, total: 0, total_pages: 0 } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
    });
    render(<MemoryRouter><QuotationsPage /></MemoryRouter>);
    expect(screen.getByText("No quotations yet")).toBeInTheDocument();
    expect(screen.getByText(/create your first quotation/i)).toBeInTheDocument();
  });

  it("shows an error state with a retry action", async () => {
    const refetch = vi.fn();
    useQuotationsMock.mockReturnValue({ data: undefined, isLoading: false, isError: true, error: new Error("Network down"), refetch });
    const user = userEvent.setup();
    render(<MemoryRouter><QuotationsPage /></MemoryRouter>);

    expect(screen.getByText(/could not load quotations/i)).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /retry/i }));
    expect(refetch).toHaveBeenCalled();
  });
});
