import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AboutPage } from "./AboutPage";

const useAuthMock = vi.fn();
vi.mock("@/context/AuthContext", () => ({ useAuth: () => useAuthMock() }));

function renderPage() {
  return render(
    <MemoryRouter>
      <AboutPage />
    </MemoryRouter>,
  );
}

describe("AboutPage", () => {
  beforeEach(() => {
    useAuthMock.mockReturnValue({ isAuthenticated: false });
  });

  it("explains what FlowDesk is without inventing metrics or history", () => {
    renderPage();
    expect(screen.getByRole("heading", { level: 1, name: /One workspace for running your business/i })).toBeInTheDocument();
    expect(screen.getByText(/A connected system of record for daily operations/i)).toBeInTheDocument();
    expect(screen.queryByText(/customers worldwide|award|founded in|since \d{4}/i)).not.toBeInTheDocument();
  });

  it("lists the real product capabilities", () => {
    renderPage();
    // Scoped to <main>: several labels below (Customers, Inventory, Orders,
    // Invoices, Reports) also appear as footer product links on this page.
    const main = within(screen.getByRole("main"));
    for (const label of [
      "Customers", "Suppliers", "Products", "Inventory", "Orders", "Quotations",
      "Purchase orders", "Expenses", "Invoices", "Reports", "Notifications", "User management & RBAC",
    ]) {
      expect(main.getByText(label)).toBeInTheDocument();
    }
  });

  it("sends a guest to registration and a signed-in user to the dashboard via the CTA", () => {
    const { unmount } = renderPage();
    expect(screen.getByRole("link", { name: /Start your workspace/i })).toHaveAttribute("href", "/register");
    unmount();

    useAuthMock.mockReturnValue({ isAuthenticated: true });
    renderPage();
    expect(screen.getByRole("link", { name: /Open your workspace/i })).toHaveAttribute("href", "/dashboard");
  });

  it("also offers a way back to the landing page", () => {
    renderPage();
    expect(screen.getByRole("link", { name: "Back to home" })).toHaveAttribute("href", "/");
  });

  it("sets a descriptive document title", () => {
    renderPage();
    expect(document.title).toMatch(/About FlowDesk/);
  });
});
