import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { SupplierDetailPage } from "./SupplierDetailPage";

const useSupplier = vi.fn(); const useProducts = vi.fn();
vi.mock("@/features/suppliers/hooks", () => ({ useSupplier: (...args: unknown[]) => useSupplier(...args) }));
vi.mock("@/features/products/hooks", () => ({ useProducts: (...args: unknown[]) => useProducts(...args) }));
function renderPage() { return render(<MemoryRouter initialEntries={["/suppliers/s1"]}><Routes><Route path="/suppliers/:supplierId" element={<SupplierDetailPage />} /></Routes></MemoryRouter>); }
describe("SupplierDetailPage data", () => {
  beforeEach(() => { useSupplier.mockReturnValue({ data: { id: "s1", name: "Parts Co", company: null, email: null, phone: null, address: null, city: null, state: null, country: null, tax_id: null, notes: null }, isLoading: false }); useProducts.mockReturnValue({ data: { items: [{ id: "p1", name: "Widget", sku: "W-1", current_stock: 7, unit: "unit", status: "ACTIVE" }], meta: { page: 1, page_size: 10, total: 1, total_pages: 1 } }, isLoading: false, isError: false, refetch: vi.fn() }); });
  it("shows a real linked-product count and list without fake payables", () => { renderPage(); expect(screen.getByText("Linked products")).toBeInTheDocument(); expect(screen.getByText("Widget")).toBeInTheDocument(); expect(screen.queryByText("Outstanding payments")).not.toBeInTheDocument(); expect(screen.queryByText(/once the inventory and payments modules are built/i)).not.toBeInTheDocument(); });
  it("shows an empty linked-products state", () => { useProducts.mockReturnValue({ data: { items: [], meta: { page: 1, page_size: 10, total: 0, total_pages: 0 } }, isLoading: false, isError: false }); renderPage(); expect(screen.getByText("No products yet")).toBeInTheDocument(); });
});
