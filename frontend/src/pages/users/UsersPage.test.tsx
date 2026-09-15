import { render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { UsersPage } from "./UsersPage";

const hasPermission = vi.fn();
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ user: { id: "current" }, hasPermission }) }));
vi.mock("@/context/ToastContext", () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn() }) }));
vi.mock("@/features/users/hooks", () => ({ useUsers: () => ({ data: { items: [{ id: "u1", full_name: "Ada Lovelace", email: "ada@example.com", role: "MANAGER", is_active: true, last_login_at: null, created_at: "2026-01-01" }], meta: { page: 1, page_size: 20, total: 1, total_pages: 1 } }, isLoading: false }), useDeleteUser: () => ({ mutateAsync: vi.fn() }), useCreateUser: () => ({ mutateAsync: vi.fn(), isPending: false }), useUpdateUser: () => ({ mutateAsync: vi.fn(), isPending: false }) }));

describe("UsersPage edit permission", () => {
  beforeEach(() => hasPermission.mockImplementation((code: string) => code === "users:update"));
  it("renders an accessible Edit action when users:update is granted", () => { render(<UsersPage />); expect(screen.getByRole("button", { name: "Edit Ada Lovelace" })).toBeInTheDocument(); });
  it("hides Edit when users:update is missing", () => { hasPermission.mockReturnValue(false); render(<UsersPage />); expect(screen.queryByRole("button", { name: /Edit Ada/ })).not.toBeInTheDocument(); });
});
