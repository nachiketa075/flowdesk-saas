import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NotificationsPage } from "./NotificationsPage";
import { PermissionRoute } from "@/layouts/PermissionRoute";
import type { Notification } from "@/types/notification";

const useNotificationsMock = vi.fn();
const useUnreadNotificationCountMock = vi.fn();
const markReadMutate = vi.fn();
const markAllReadMutate = vi.fn();
const refetchMock = vi.fn();

vi.mock("@/features/notifications/hooks", () => ({
  useNotifications: (...args: unknown[]) => useNotificationsMock(...args),
  useUnreadNotificationCount: (...args: unknown[]) => useUnreadNotificationCountMock(...args),
  useMarkNotificationRead: () => ({ mutate: markReadMutate, isPending: false }),
  useMarkAllNotificationsRead: () => ({ mutate: markAllReadMutate, isPending: false }),
}));

const hasPermissionMock = vi.fn();
vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({ hasPermission: hasPermissionMock }),
}));

const notification = (overrides: Partial<Notification>): Notification => ({
  id: "n1",
  type: "SYSTEM",
  title: "Notice",
  message: "Something happened",
  is_read: false,
  read_at: null,
  entity_type: null,
  entity_id: null,
  created_at: new Date().toISOString(),
  ...overrides,
});

function setListState(overrides: Partial<ReturnType<typeof useNotificationsMock>> = {}) {
  useNotificationsMock.mockReturnValue({
    data: { items: [], meta: { page: 1, page_size: 20, total: 0, total_pages: 0 } },
    isLoading: false,
    isError: false,
    error: null,
    refetch: refetchMock,
    isFetching: false,
    ...overrides,
  });
}

function renderPage() {
  return render(
    <MemoryRouter>
      <NotificationsPage />
    </MemoryRouter>,
  );
}

describe("NotificationsPage", () => {
  beforeEach(() => {
    hasPermissionMock.mockReset().mockReturnValue(true);
    useNotificationsMock.mockReset();
    useUnreadNotificationCountMock.mockReset().mockReturnValue({ data: 0 });
    markReadMutate.mockReset();
    markAllReadMutate.mockReset();
    refetchMock.mockReset();
    setListState();
  });

  it("renders the page header", () => {
    renderPage();
    expect(screen.getByRole("heading", { name: "Notifications" })).toBeInTheDocument();
    expect(screen.getByText("Stay updated on important business activity.")).toBeInTheDocument();
  });

  it("renders real notifications newest-first as provided by the query", () => {
    setListState({
      data: {
        items: [notification({ title: "Low stock alert", message: "Gold Ring is running low." })],
        meta: { page: 1, page_size: 20, total: 1, total_pages: 1 },
      },
    });
    renderPage();
    expect(screen.getByText("Low stock alert")).toBeInTheDocument();
    expect(screen.getByText("Gold Ring is running low.")).toBeInTheDocument();
    expect(screen.getByText("Just now")).toBeInTheDocument();
  });

  it("defaults to the All filter and switches to Unread, resetting to page 1", async () => {
    const user = userEvent.setup();
    renderPage();

    expect(useNotificationsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, pageSize: 20, unreadOnly: false }),
    );

    await user.click(screen.getByRole("button", { name: "Unread" }));
    expect(useNotificationsMock).toHaveBeenLastCalledWith(
      expect.objectContaining({ page: 1, pageSize: 20, unreadOnly: true }),
    );
    expect(screen.getByRole("button", { name: "Unread" })).toHaveAttribute("aria-pressed", "true");
    expect(screen.getByRole("button", { name: "All" })).toHaveAttribute("aria-pressed", "false");
  });

  it("paginates through the backend pagination controls", async () => {
    setListState({
      data: {
        items: [notification({ id: "p1" })],
        meta: { page: 1, page_size: 20, total: 40, total_pages: 2 },
      },
    });
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Next" }));
    expect(useNotificationsMock).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
  });

  it("shows unread notifications with a non-color-only indicator, distinct from read ones", () => {
    setListState({
      data: {
        items: [
          notification({ id: "unread-1", title: "Unread one", is_read: false }),
          notification({ id: "read-1", title: "Read one", is_read: true }),
        ],
        meta: { page: 1, page_size: 20, total: 2, total_pages: 1 },
      },
    });
    renderPage();

    const unreadRow = screen.getByText("Unread one").closest("button")!;
    const readRow = screen.getByText("Read one").closest("button")!;
    expect(unreadRow.textContent).toContain("(unread)");
    expect(readRow.textContent).not.toContain("(unread)");
  });

  it("marks a notification read when clicked", async () => {
    setListState({
      data: { items: [notification({ id: "n42", is_read: false })], meta: { page: 1, page_size: 20, total: 1, total_pages: 1 } },
    });
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByText("Notice"));
    expect(markReadMutate).toHaveBeenCalledWith("n42");
  });

  it("renders a valid entity as a navigable link, and an unmapped entity as a plain row", () => {
    setListState({
      data: {
        items: [
          notification({ id: "prod-notif", title: "Low stock item", entity_type: "product", entity_id: "prod-1" }),
          notification({ id: "sys-notif", title: "System note", entity_type: "unmapped_type", entity_id: "x" }),
        ],
        meta: { page: 1, page_size: 20, total: 2, total_pages: 1 },
      },
    });
    renderPage();

    expect(screen.getByRole("link", { name: /Low stock item/ })).toHaveAttribute("href", "/products/prod-1");
    expect(screen.queryByRole("link", { name: /System note/ })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: /System note/ })).toBeInTheDocument();
  });

  it("shows Mark all as read only when unread notifications exist, and calls it", async () => {
    useUnreadNotificationCountMock.mockReturnValue({ data: 3 });
    const user = userEvent.setup();
    renderPage();
    const button = screen.getByRole("button", { name: /mark all as read/i });
    await user.click(button);
    expect(markAllReadMutate).toHaveBeenCalled();
  });

  it("hides Mark all as read when there is nothing unread", () => {
    useUnreadNotificationCountMock.mockReturnValue({ data: 0 });
    renderPage();
    expect(screen.queryByRole("button", { name: /mark all as read/i })).not.toBeInTheDocument();
  });

  it("shows the all-caught-up empty state for the Unread filter", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: "Unread" }));
    expect(screen.getByText("You're all caught up")).toBeInTheDocument();
  });

  it("shows the no-notifications empty state for the All filter", () => {
    renderPage();
    expect(screen.getByText("No notifications yet")).toBeInTheDocument();
  });

  it("shows a recoverable error state and retries", async () => {
    setListState({ isError: true, error: new Error("Network Error"), data: undefined });
    const user = userEvent.setup();
    renderPage();
    expect(screen.getByText("Couldn't load notifications")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Retry" }));
    expect(refetchMock).toHaveBeenCalled();
  });

  it("renders when the route permission is granted", () => {
    hasPermissionMock.mockReturnValue(true);
    render(
      <MemoryRouter initialEntries={["/notifications"]}>
        <Routes>
          <Route path="/dashboard" element={<div>Dashboard</div>} />
          <Route element={<PermissionRoute permission="notifications:read" />}>
            <Route path="/notifications" element={<NotificationsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByRole("heading", { name: "Notifications" })).toBeInTheDocument();
  });

  it("redirects away when the route permission is denied", () => {
    hasPermissionMock.mockReturnValue(false);
    render(
      <MemoryRouter initialEntries={["/notifications"]}>
        <Routes>
          <Route path="/access-restricted" element={<div>Access restricted</div>} />
          <Route element={<PermissionRoute permission="notifications:read" />}>
            <Route path="/notifications" element={<NotificationsPage />} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );
    expect(screen.getByText("Access restricted")).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Notifications" })).not.toBeInTheDocument();
  });
});
