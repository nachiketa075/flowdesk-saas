import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { Footer } from "./Footer";

const useAuthMock = vi.fn();
vi.mock("@/context/AuthContext", () => ({ useAuth: () => useAuthMock() }));

function renderFooter() {
  return render(
    <MemoryRouter>
      <Footer />
    </MemoryRouter>,
  );
}

describe("Footer", () => {
  beforeEach(() => {
    useAuthMock.mockReturnValue({ isAuthenticated: false });
  });

  it("renders the brand section with a home link and value statement", () => {
    renderFooter();
    expect(screen.getByRole("link", { name: "FlowDesk home" })).toHaveAttribute("href", "/");
    expect(screen.getByText(/Manage your business with clarity\./)).toBeInTheDocument();
  });

  it("lists all required product links pointing at real in-app routes", () => {
    renderFooter();
    const expected: Record<string, string> = {
      Dashboard: "/dashboard",
      Customers: "/customers",
      Inventory: "/inventory",
      Orders: "/orders",
      Invoices: "/invoices",
      Reports: "/reports",
    };
    for (const [label, href] of Object.entries(expected)) {
      expect(screen.getByRole("link", { name: label })).toHaveAttribute("href", href);
    }
  });

  it("lists company links", () => {
    renderFooter();
    expect(screen.getByRole("link", { name: "About Us" })).toHaveAttribute("href", "/about");
    expect(screen.getByRole("link", { name: "Contact Us" })).toHaveAttribute("href", "/contact");
  });

  it("lists legal links", () => {
    renderFooter();
    expect(screen.getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
    expect(screen.getByRole("link", { name: "Terms of Service" })).toHaveAttribute("href", "/terms");
  });

  it("shows a dynamic copyright year and a safe external credit link", () => {
    renderFooter();
    const year = new Date().getFullYear();
    expect(screen.getByText(`© ${year} FlowDesk. All rights reserved.`)).toBeInTheDocument();

    const credit = screen.getByRole("link", { name: /Built by Nachiketa Kashyap/ });
    expect(credit).toHaveAttribute("href", "https://github.com/nachiketa075");
    expect(credit).toHaveAttribute("target", "_blank");
    expect(credit).toHaveAttribute("rel", expect.stringContaining("noopener"));
    expect(credit).toHaveAttribute("rel", expect.stringContaining("noreferrer"));
  });

  it("does not render dead placeholder or fake social links", () => {
    renderFooter();
    expect(screen.queryByText(/Facebook|Twitter|Instagram|LinkedIn/i)).not.toBeInTheDocument();
    expect(screen.queryByRole("link", { name: "#" })).not.toBeInTheDocument();
  });
});
