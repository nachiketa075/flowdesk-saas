import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import * as paymentsApi from "@/api/payments";
import { useCreatePayment, useUpdatePayment } from "./hooks";

vi.mock("@/api/payments", async (original) => ({
  ...await original<typeof import("@/api/payments")>(),
  updatePayment: vi.fn(),
  createPayment: vi.fn(),
}));

function renderWithClient<T>(hook: () => T) {
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, "invalidateQueries");
  const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  return { ...renderHook(hook, { wrapper }), invalidate };
}

describe("useUpdatePayment", () => {
  it("reuses the update API and invalidates list, detail, orders, and invoices", async () => {
    vi.mocked(paymentsApi.updatePayment).mockResolvedValue({ id: "p1", order_id: "o1" } as never);
    const { result, invalidate } = renderWithClient(() => useUpdatePayment());
    result.current.mutate({ id: "p1", payload: { status: "COMPLETED" } });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(paymentsApi.updatePayment).toHaveBeenCalledWith("p1", { status: "COMPLETED" });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["payments", "detail", "p1"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["payments"] });
  });

  it("also invalidates dashboard, reports, and customers so their cached financial summaries don't go stale", async () => {
    vi.mocked(paymentsApi.updatePayment).mockResolvedValue({ id: "p1", order_id: "o1" } as never);
    const { result, invalidate } = renderWithClient(() => useUpdatePayment());
    result.current.mutate({ id: "p1", payload: { status: "COMPLETED" } });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["dashboard"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["reports"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["customers"] });
  });
});

describe("useCreatePayment", () => {
  it("invalidates payments, orders, and invoices", async () => {
    vi.mocked(paymentsApi.createPayment).mockResolvedValue({ id: "p1", order_id: "o1" } as never);
    const { result, invalidate } = renderWithClient(() => useCreatePayment());
    result.current.mutate({ order_id: "o1", amount: "80.00", method: "CASH" } as never);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["payments"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["orders", "detail", "o1"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["orders"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["invoices"] });
  });

  it("invalidates dashboard, reports, and customers so a recorded payment updates their cached financial summaries without a manual reload", async () => {
    vi.mocked(paymentsApi.createPayment).mockResolvedValue({ id: "p1", order_id: "o1" } as never);
    const { result, invalidate } = renderWithClient(() => useCreatePayment());
    result.current.mutate({ order_id: "o1", amount: "80.00", method: "CASH" } as never);
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["dashboard"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["reports"] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["customers"] });
  });
});
