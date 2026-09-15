import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Topbar } from "./Topbar";

const logout = vi.fn();

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({ user: { full_name: "Ada Lovelace", email: "ada@example.com", role: "OWNER" }, logout }),
}));
vi.mock("@/context/ThemeContext", () => ({ useTheme: () => ({ theme: "light", toggleTheme: vi.fn() }) }));
vi.mock("@/context/ToastContext", () => ({ useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }) }));
vi.mock("@/features/notifications/NotificationBell", () => ({ NotificationBell: () => null }));

function renderTopbar(onSearchClick = vi.fn()) {
  render(
    <MemoryRouter>
      <Topbar onMenuClick={vi.fn()} onSearchClick={onSearchClick} />
    </MemoryRouter>,
  );
  return onSearchClick;
}

describe("Topbar", () => {
  beforeEach(() => vi.clearAllMocks());

  it("renders a search trigger with an accessible label", () => {
    renderTopbar();
    expect(screen.getByRole("button", { name: "Search FlowDesk" })).toBeInTheDocument();
  });

  it("calls onSearchClick when the trigger is activated", async () => {
    const user = userEvent.setup();
    const onSearchClick = renderTopbar();
    await user.click(screen.getByRole("button", { name: "Search FlowDesk" }));
    expect(onSearchClick).toHaveBeenCalled();
  });

  it("shows a keyboard shortcut hint", () => {
    renderTopbar();
    expect(screen.getByRole("button", { name: "Search FlowDesk" }).textContent).toMatch(/K/);
  });
});
