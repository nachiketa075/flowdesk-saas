import type { ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useUpdateUser } from "./hooks";
import * as usersApi from "@/api/users";

vi.mock("@/api/users", async (importOriginal) => ({ ...await importOriginal<typeof import("@/api/users")>(), updateUser: vi.fn() }));

describe("useUpdateUser", () => {
  it("reuses the update API and invalidates the users list", async () => {
    vi.mocked(usersApi.updateUser).mockResolvedValue({ id: "u1", email: "ada@example.com", full_name: "Ada Byron", role: "ADMIN", is_active: true, last_login_at: null, created_at: "2026-01-01" });
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const invalidate = vi.spyOn(client, "invalidateQueries");
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    const { result } = renderHook(() => useUpdateUser(), { wrapper });
    result.current.mutate({ userId: "u1", payload: { full_name: "Ada Byron", role: "ADMIN" } });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    expect(usersApi.updateUser).toHaveBeenCalledWith("u1", { full_name: "Ada Byron", role: "ADMIN" });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["users"] });
  });
});
