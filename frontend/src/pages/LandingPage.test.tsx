import { fireEvent, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LandingPage } from "./LandingPage";

const useAuthMock = vi.fn();
vi.mock("@/context/AuthContext", () => ({ useAuth: () => useAuthMock() }));

class ImmediateIntersectionObserver {
  constructor(private callback: IntersectionObserverCallback) {}
  observe(element: Element) { this.callback([{ isIntersecting: true, target: element } as IntersectionObserverEntry], this as unknown as IntersectionObserver); }
  disconnect() {}
  unobserve() {}
  takeRecords() { return []; }
  root = null; rootMargin = "0px"; thresholds = [0];
}

function renderPage() { return render(<MemoryRouter><LandingPage /></MemoryRouter>); }

describe("LandingPage", () => {
  beforeEach(() => {
    useAuthMock.mockReturnValue({ isAuthenticated: false });
    vi.stubGlobal("IntersectionObserver", ImmediateIntersectionObserver);
    Object.defineProperty(window, "scrollY", { configurable: true, value: 0 });
  });

  it("explains the product immediately and labels demo metrics", () => {
    const { container } = renderPage();
    expect(screen.getByRole("heading", { name: /Run your business with clarity/i })).toBeInTheDocument();
    expect(screen.getByText("Product preview · Demo data")).toBeInTheDocument();
    expect(screen.getByText(/No fictional platform statistics/i)).toBeInTheDocument();
    expect(container.querySelectorAll("img")).toHaveLength(0);
  });

  it("shows all core capabilities and marks Smart Import as available", () => {
    renderPage();
    expect(screen.getByText("Customers & suppliers")).toBeInTheDocument();
    expect(screen.getByText("Invoices & payments")).toBeInTheDocument();
    expect(screen.getByText("Available now")).toBeInTheDocument();
    expect(screen.getByText(/available today from the new product screen/i)).toBeInTheDocument();
  });

  it("strengthens the navbar after scrolling", () => {
    renderPage();
    const header = screen.getByRole("navigation", { name: "Primary navigation" }).parentElement!;
    expect(header).toHaveClass("border-transparent");
    Object.defineProperty(window, "scrollY", { configurable: true, value: 48 });
    fireEvent.scroll(window);
    expect(header).toHaveClass("bg-white/90");
  });

  it("opens an accessible mobile navigation menu", async () => {
    const user = userEvent.setup(); renderPage();
    const toggle = screen.getByRole("button", { name: "Toggle navigation" });
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    await user.click(toggle);
    expect(toggle).toHaveAttribute("aria-expanded", "true");
    expect(screen.getAllByRole("link", { name: "Sign in" })).toHaveLength(2);
    expect(toggle).toHaveAttribute("aria-controls", "public-mobile-menu");
    await user.keyboard("{Escape}");
    expect(toggle).toHaveAttribute("aria-expanded", "false");
    expect(toggle).toHaveFocus();
  });

  it("sends guests to registration and signed-in users to the dashboard", () => {
    const first = renderPage();
    for (const brandLink of screen.getAllByRole("link", { name: "FlowDesk home" })) {
      expect(brandLink).toHaveAttribute("href", "/");
    }
    expect(screen.getAllByRole("link", { name: /Start (free|your workspace)/i })[0]).toHaveAttribute("href", "/register");
    first.unmount();
    useAuthMock.mockReturnValue({ isAuthenticated: true });
    renderPage();
    for (const brandLink of screen.getAllByRole("link", { name: "FlowDesk home" })) {
      expect(brandLink).toHaveAttribute("href", "/dashboard");
    }
    expect(screen.getAllByRole("link", { name: /Open (app|your workspace)/i })[0]).toHaveAttribute("href", "/dashboard");
  });
});
