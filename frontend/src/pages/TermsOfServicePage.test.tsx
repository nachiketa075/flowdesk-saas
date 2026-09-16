import { render, screen, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { TermsOfServicePage } from "./TermsOfServicePage";

const useAuthMock = vi.fn();
vi.mock("@/context/AuthContext", () => ({ useAuth: () => useAuthMock() }));

describe("TermsOfServicePage", () => {
  beforeEach(() => {
    useAuthMock.mockReturnValue({ isAuthenticated: false });
  });

  it("covers the required terms topics", () => {
    render(<MemoryRouter><TermsOfServicePage /></MemoryRouter>);
    expect(screen.getByRole("heading", { level: 1, name: "Terms of Service" })).toBeInTheDocument();
    expect(screen.getByText(/Acceptance of terms/)).toBeInTheDocument();
    expect(screen.getByText(/Account responsibilities/)).toBeInTheDocument();
    expect(screen.getByText(/Permitted use/)).toBeInTheDocument();
    expect(screen.getByText(/Prohibited activities/)).toBeInTheDocument();
    expect(screen.getByText(/User-provided business data/)).toBeInTheDocument();
    expect(screen.getByText(/Service availability/)).toBeInTheDocument();
    expect(screen.getByText(/Intellectual property/)).toBeInTheDocument();
    expect(screen.getByText(/Disclaimer and limitation of liability/)).toBeInTheDocument();
    expect(screen.getByText(/Account termination/)).toBeInTheDocument();
    expect(screen.getByText(/Changes to these terms/)).toBeInTheDocument();
    expect(document.title).toMatch(/Terms of Service/);
  });

  it("links to the privacy policy", () => {
    render(<MemoryRouter><TermsOfServicePage /></MemoryRouter>);
    // Scoped to <main>: the footer's Legal column also has a "Privacy Policy" link.
    expect(within(screen.getByRole("main")).getByRole("link", { name: "Privacy Policy" })).toHaveAttribute("href", "/privacy");
  });
});
