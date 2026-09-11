import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { NotificationBell } from "./NotificationBell";
import type { Notification } from "@/types/notification";

const hasPermissionMock = vi.fn();
vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({ hasPermission: hasPermissionMock }),
}));

const useNotificationsMock = vi.fn();
const useUnreadNotificationCountMock = vi.fn();
const markReadMutate = vi.fn();
const markAllReadMutate = vi.fn();
const refetchMock = vi.fn();

vi.mock("./hooks", () => ({
  useNotifications: (...args: unknown[]) => useNotificationsMock(...args),
  useUnreadNotificationCount: (...args: unknown[]) => useUnreadNotificationCountMock(...args),
  useMarkNotificationRead: () => ({ mutate: markReadMutate, isPending: false }),
  useMarkAllNotificationsRead: () => ({ mutate: markAllReadMutate, isPending: false }),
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
    data: { items: [], meta: { page: 1, page_size: 10, total: 0, total_pages: 0 } },
    isLoading: false,
    isError: false,
    error: null,
    refetch: refetchMock,
    isFetching: false,
    ...overrides,
  });
}

function renderBell() {
  return render(
    <MemoryRouter>
      <NotificationBell />
    </MemoryRouter>,
  );
}

describe("NotificationBell", () => {
  beforeEach(() => {
    hasPermissionMock.mockReset().mockReturnValue(true);
    useNotificationsMock.mockReset();
    useUnreadNotificationCountMock.mockReset().mockReturnValue({ data: 0 });
    markReadMutate.mockReset();
    markAllReadMutate.mockReset();
    refetchMock.mockReset();
    setListState();
  });

  it("renders nothing when the user lacks notifications:read", () => {
    hasPermissionMock.mockReturnValue(false);
    renderBell();
    expect(screen.queryByRole("button", { name: /notifications/i })).not.toBeInTheDocument();
  });

  it("renders the bell with an accessible label", () => {
    renderBell();
    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument();
  });

  it("shows the unread badge with the exact count", () => {
    useUnreadNotificationCountMock.mockReturnValue({ data: 5 });
    renderBell();
    expect(screen.getByText("5")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Notifications, 5 unread" })).toBeInTheDocument();
  });

  it("caps the badge at 99+", () => {
    useUnreadNotificationCountMock.mockReturnValue({ data: 150 });
    renderBell();
    expect(screen.getByText("99+")).toBeInTheDocument();
  });

  it("hides the badge when unread count is zero", () => {
    useUnreadNotificationCountMock.mockReturnValue({ data: 0 });
    renderBell();
    expect(screen.getByRole("button", { name: "Notifications" })).toBeInTheDocument();
    expect(screen.queryByText("0")).not.toBeInTheDocument();
  });

  it("opens the panel on click and shows the header", async () => {
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByRole("button", { name: "Notifications" }));
    expect(screen.getByText("Notifications", { selector: "h3" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "View all notifications" })).toHaveAttribute("href", "/notifications");
  });

  it("shows a loading skeleton while fetching", async () => {
    setListState({ isLoading: true, data: undefined });
    const user = userEvent.setup();
    const { container } = renderBell();
    await user.click(screen.getByRole("button", { name: "Notifications" }));
    expect(container.querySelectorAll(".animate-pulse").length).toBeGreaterThan(0);
  });

  it("renders the notification list with title, message, and time", async () => {
    setListState({ data: { items: [notification({ title: "Low stock", message: "Gold Ring is low" })], meta: { page: 1, page_size: 10, total: 1, total_pages: 1 } } });
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByRole("button", { name: "Notifications" }));
    expect(screen.getByText("Low stock")).toBeInTheDocument();
    expect(screen.getByText("Gold Ring is low")).toBeInTheDocument();
    expect(screen.getByText("Just now")).toBeInTheDocument();
  });

  it("marks the unread state visually distinct from color alone", async () => {
    setListState({
      data: {
        items: [
          notification({ id: "unread-1", title: "Unread one", is_read: false }),
          notification({ id: "read-1", title: "Read one", is_read: true }),
        ],
        meta: { page: 1, page_size: 10, total: 2, total_pages: 1 },
      },
    });
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByRole("button", { name: "Notifications" }));

    const unreadItem = screen.getByText("Unread one").closest("button")!;
    const readItem = screen.getByText("Read one").closest("button")!;
    expect(within(unreadItem).getByText("(unread)")).toBeInTheDocument();
    expect(within(readItem).queryByText("(unread)")).not.toBeInTheDocument();
  });

  it("marks a single unread notification as read when clicked", async () => {
    setListState({
      data: { items: [notification({ id: "n42", is_read: false })], meta: { page: 1, page_size: 10, total: 1, total_pages: 1 } },
    });
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByRole("button", { name: "Notifications" }));
    await user.click(screen.getByText("Notice"));
    expect(markReadMutate).toHaveBeenCalledWith("n42");
  });

  it("does not re-trigger mark-read for an already-read notification", async () => {
    setListState({
      data: { items: [notification({ id: "n43", is_read: true })], meta: { page: 1, page_size: 10, total: 1, total_pages: 1 } },
    });
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByRole("button", { name: "Notifications" }));
    await user.click(screen.getByText("Notice"));
    expect(markReadMutate).not.toHaveBeenCalled();
  });

  it("shows Mark all as read only when there are unread notifications, and calls it", async () => {
    useUnreadNotificationCountMock.mockReturnValue({ data: 2 });
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByRole("button", { name: "Notifications, 2 unread" }));
    const markAllButton = screen.getByRole("button", { name: /mark all as read/i });
    await user.click(markAllButton);
    expect(markAllReadMutate).toHaveBeenCalled();
  });

  it("hides Mark all as read when unread count is zero", async () => {
    useUnreadNotificationCountMock.mockReturnValue({ data: 0 });
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByRole("button", { name: "Notifications" }));
    expect(screen.queryByRole("button", { name: /mark all as read/i })).not.toBeInTheDocument();
  });

  it("shows an empty state when there are no notifications", async () => {
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByRole("button", { name: "Notifications" }));
    expect(screen.getByText("You're all caught up")).toBeInTheDocument();
  });

  it("shows a recoverable error state and retries on click", async () => {
    setListState({ isError: true, error: new Error("Network Error"), data: undefined });
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByRole("button", { name: "Notifications" }));
    expect(screen.getByText("Couldn't load notifications")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Try again" }));
    expect(refetchMock).toHaveBeenCalled();
  });

  it("closes the panel on Escape", async () => {
    const user = userEvent.setup();
    renderBell();
    await user.click(screen.getByRole("button", { name: "Notifications" }));
    expect(screen.getByText("Notifications", { selector: "h3" })).toBeInTheDocument();
    await user.keyboard("{Escape}");
    await waitFor(() => {
      expect(screen.queryByText("Notifications", { selector: "h3" })).not.toBeInTheDocument();
    });
  });
});
