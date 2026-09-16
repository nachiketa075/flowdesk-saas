import { render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PrivacyPolicyPage } from "./PrivacyPolicyPage";

const useAuthMock = vi.fn();
vi.mock("@/context/AuthContext", () => ({ useAuth: () => useAuthMock() }));

describe("PrivacyPolicyPage", () => {
  beforeEach(() => {
    useAuthMock.mockReturnValue({ isAuthenticated: false });
  });

  it("covers the required policy topics without unverified compliance claims", () => {
    render(<MemoryRouter><PrivacyPolicyPage /></MemoryRouter>);
    expect(screen.getByRole("heading", { level: 1, name: "Privacy Policy" })).toBeInTheDocument();
    expect(screen.getByText(/Account and business data we collect/)).toBeInTheDocument();
    expect(screen.getByText(/Authentication and cookies/)).toBeInTheDocument();
    expect(screen.getByText(/How we use information/)).toBeInTheDocument();
    expect(screen.getByText(/Data storage and security/)).toBeInTheDocument();
    expect(screen.getByText(/Third-party hosting services/)).toBeInTheDocument();
    expect(screen.getByText(/Data retention and deletion/)).toBeInTheDocument();
    expect(screen.getByText(/Your responsibilities/)).toBeInTheDocument();
    expect(screen.getAllByText(/nachiketa075@gmail.com/).length).toBeGreaterThan(0);
    expect(screen.queryByText(/GDPR|SOC ?2|ISO ?27001|certified/i)).not.toBeInTheDocument();
    expect(document.title).toMatch(/Privacy Policy/);
  });
});
