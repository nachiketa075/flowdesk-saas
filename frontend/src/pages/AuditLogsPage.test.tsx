import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AuditLogsPage } from "./AuditLogsPage";
import { PermissionRoute } from "@/layouts/PermissionRoute";

const useAuditLogsMock = vi.fn();
vi.mock("@/features/auditLogs/hooks", () => ({ useAuditLogs: (...args: unknown[]) => useAuditLogsMock(...args) }));

const hasPermissionMock = vi.fn();
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ hasPermission: hasPermissionMock }) }));

const log = {
  id: "log-1",
  user_id: "user-1",
  user_email: "owner@flowdesk.test",
  action: "create_customer",
  entity_type: "customer",
  entity_id: "3f2a1c9e-aaaa-bbbb-cccc-000000000000",
  old_value: null,
  new_value: { name: "Acme Retail", email: "hello@acme.test" },
  created_at: "2026-09-01T10:00:00Z",
};

function renderPage() {
  return render(
    <MemoryRouter>
      <AuditLogsPage />
    </MemoryRouter>,
  );
}

describe("AuditLogsPage", () => {
  beforeEach(() => {
    useAuditLogsMock.mockReset();
    useAuditLogsMock.mockReturnValue({
      data: { items: [log], meta: { page: 1, page_size: 20, total: 1, total_pages: 1 } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      isFetching: false,
    });
  });

  it("renders the page header", () => {
    renderPage();
    expect(screen.getByRole("heading", { name: "Audit Logs" })).toBeInTheDocument();
    expect(screen.getByText("Track important activity across your business.")).toBeInTheDocument();
  });

  it("displays real audit log fields", () => {
    renderPage();
    expect(screen.getByText("owner@flowdesk.test")).toBeInTheDocument();
    // "Create customer"/"Customer" also appear as filter <option> labels, so there
    // are two matches each -- the action badge and the entity cell are the extra one.
    expect(screen.getAllByText("Create customer")).toHaveLength(2);
    expect(screen.getAllByText("Customer")).toHaveLength(2);
    expect(screen.getByText("3f2a1c9e")).toBeInTheDocument();
    expect(screen.getByText(/name: Acme Retail/)).toBeInTheDocument();
  });

  it("shows a loading skeleton", () => {
    useAuditLogsMock.mockReturnValue({ data: undefined, isLoading: true, isError: false, refetch: vi.fn(), isFetching: false });
    renderPage();
    expect(screen.queryByText("owner@flowdesk.test")).not.toBeInTheDocument();
  });

  it("shows a useful empty state", () => {
    useAuditLogsMock.mockReturnValue({
      data: { items: [], meta: { page: 1, page_size: 20, total: 0, total_pages: 0 } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      isFetching: false,
    });
    renderPage();
    expect(screen.getByText("No activity yet")).toBeInTheDocument();
  });

  it("shows an error state with a working retry action", async () => {
    const refetch = vi.fn();
    const user = userEvent.setup();
    useAuditLogsMock.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
      error: new Error("Network down"),
      refetch,
      isFetching: false,
    });
    renderPage();

    expect(screen.getByText("Couldn't load audit logs")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: /retry/i }));
    expect(refetch).toHaveBeenCalledTimes(1);
  });

  it("paginates using the shared Pagination component", async () => {
    const user = userEvent.setup();
    useAuditLogsMock.mockReturnValue({
      data: { items: [log], meta: { page: 1, page_size: 20, total: 40, total_pages: 2 } },
      isLoading: false,
      isError: false,
      refetch: vi.fn(),
      isFetching: false,
    });
    renderPage();

    await user.click(screen.getByRole("button", { name: "Next" }));
    await waitFor(() => {
      const latest = useAuditLogsMock.mock.calls.at(-1)?.[0];
      expect(latest).toMatchObject({ page: 2 });
    });
  });

  it("passes supported filters to the query and resets to page 1", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.selectOptions(screen.getByLabelText("Action"), "create_customer");
    await waitFor(() => {
      const latest = useAuditLogsMock.mock.calls.at(-1)?.[0];
      expect(latest).toMatchObject({ page: 1, action: "create_customer" });
    });

    await user.selectOptions(screen.getByLabelText("Entity"), "customer");
    await waitFor(() => {
      const latest = useAuditLogsMock.mock.calls.at(-1)?.[0];
      expect(latest).toMatchObject({ action: "create_customer", entityType: "customer" });
    });

    await user.type(screen.getByLabelText("From"), "2026-09-01");
    await waitFor(() => {
      const latest = useAuditLogsMock.mock.calls.at(-1)?.[0];
      expect(typeof latest.dateFrom).toBe("string");
    });
  });

  it("does not render the page when audit_logs:read is missing", () => {
    hasPermissionMock.mockReturnValue(false);
    render(
      <MemoryRouter initialEntries={["/audit-logs"]}>
        <Routes>
          <Route path="/access-restricted" element={<div>Access restricted</div>} />
          <Route element={<PermissionRoute permission="audit_logs:read" />}>
            <Route path="/audit-logs" element={<AuditLogsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("Access restricted")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Audit Logs" })).not.toBeInTheDocument();
  });
});
