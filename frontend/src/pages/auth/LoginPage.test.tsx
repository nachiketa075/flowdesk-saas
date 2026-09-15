import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { LoginPage } from "./LoginPage";
import { brand } from "@/config/brand";

const loginMock = vi.fn();
const toastErrorMock = vi.fn();

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({ login: loginMock }),
}));

vi.mock("@/context/ToastContext", () => ({
  useToast: () => ({ error: toastErrorMock, success: vi.fn(), info: vi.fn() }),
}));

function renderLoginPage() {
  return render(
    <MemoryRouter>
      <LoginPage />
    </MemoryRouter>,
  );
}

async function submitLogin() {
  const user = userEvent.setup();
  await user.type(screen.getByLabelText(/email/i), "owner@acme.com");
  await user.type(screen.getByLabelText("Password"), "SuperSecret1");
  await user.click(screen.getByRole("button", { name: /sign in/i }));
}

function renderLoginPageWithDestinations(initialEntry: { pathname: string; state?: unknown }) {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/dashboard" element={<div>Dashboard page</div>} />
        <Route path="/customers" element={<div>Customers page</div>} />
        <Route path="/orders/:orderId" element={<div>Order detail page</div>} />
        <Route path="/access-restricted" element={<div>Access restricted page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("LoginPage", () => {
  beforeEach(() => {
    loginMock.mockReset();
    toastErrorMock.mockReset();
  });

  it("shows validation errors when submitted empty", async () => {
    const user = userEvent.setup();
    renderLoginPage();

    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByText(/email is required/i)).toBeInTheDocument();
    expect(screen.getByText(/password is required/i)).toBeInTheDocument();
    expect(loginMock).not.toHaveBeenCalled();
  });

  it("rejects an invalid email format", async () => {
    const user = userEvent.setup();
    renderLoginPage();

    await user.type(screen.getByLabelText(/email/i), "not-an-email");
    await user.type(screen.getByLabelText("Password"), "somepassword");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    expect(await screen.findByText(/enter a valid email address/i)).toBeInTheDocument();
    expect(loginMock).not.toHaveBeenCalled();
  });

  it("calls login with the entered credentials on valid submit", async () => {
    loginMock.mockResolvedValueOnce({ id: "1" });
    const user = userEvent.setup();
    renderLoginPage();

    await user.type(screen.getByLabelText(/email/i), "owner@acme.com");
    await user.type(screen.getByLabelText("Password"), "SuperSecret1");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(loginMock).toHaveBeenCalledWith("owner@acme.com", "SuperSecret1");
    });
  });

  it("shows a toast when login fails", async () => {
    loginMock.mockRejectedValueOnce(new Error("Invalid credentials"));
    const user = userEvent.setup();
    renderLoginPage();

    await user.type(screen.getByLabelText(/email/i), "owner@acme.com");
    await user.type(screen.getByLabelText("Password"), "WrongPassword1");
    await user.click(screen.getByRole("button", { name: /sign in/i }));

    await waitFor(() => {
      expect(toastErrorMock).toHaveBeenCalled();
    });
  });

  it("presents the display brand and marks preview data as demo", () => {
    renderLoginPage();

    expect(screen.getByRole("heading", { level: 1, name: "Sign in to your account" })).toBeInTheDocument();
    expect(screen.getByText(/manage your business.*with confidence/i)).toBeInTheDocument();
    expect(screen.getByLabelText(`${brand.name} product preview with demo data`)).toBeInTheDocument();
    expect(screen.getByText(/product preview.*demo data/i)).toBeInTheDocument();
  });

  it("links to the existing home, recovery, and registration routes", () => {
    renderLoginPage();

    expect(screen.getByRole("link", { name: /back to home/i })).toHaveAttribute("href", "/");
    expect(screen.getByRole("link", { name: /forgot password/i })).toHaveAttribute("href", "/forgot-password");
    expect(screen.getByRole("link", { name: /create one/i })).toHaveAttribute("href", "/register");
  });

  it("lands a permitted user on Dashboard after login", async () => {
    loginMock.mockResolvedValueOnce({ id: "1", permissions: ["dashboard:read", "customers:read"] });
    renderLoginPageWithDestinations({ pathname: "/login" });
    await submitLogin();

    expect(await screen.findByText("Dashboard page")).toBeInTheDocument();
  });

  it("lands a user without dashboard:read on the first accessible page instead", async () => {
    loginMock.mockResolvedValueOnce({ id: "2", permissions: ["customers:read", "orders:read"] });
    renderLoginPageWithDestinations({ pathname: "/login" });
    await submitLogin();

    expect(await screen.findByText("Customers page")).toBeInTheDocument();
  });

  it("preserves an internal, accessible return-to destination", async () => {
    loginMock.mockResolvedValueOnce({ id: "3", permissions: ["orders:read"] });
    renderLoginPageWithDestinations({ pathname: "/login", state: { from: "/orders/55" } });
    await submitLogin();

    expect(await screen.findByText("Order detail page")).toBeInTheDocument();
  });

  it("falls back to the accessible landing page for a denied or external return destination", async () => {
    loginMock.mockResolvedValueOnce({ id: "4", permissions: ["dashboard:read"] });
    renderLoginPageWithDestinations({ pathname: "/login", state: { from: "https://evil.com" } });
    await submitLogin();

    expect(await screen.findByText("Dashboard page")).toBeInTheDocument();
  });

  it("shows the stable access-restricted page when the user has no accessible destination", async () => {
    loginMock.mockResolvedValueOnce({ id: "5", permissions: [] });
    renderLoginPageWithDestinations({ pathname: "/login" });
    await submitLogin();

    expect(await screen.findByText("Access restricted page")).toBeInTheDocument();
  });

  it("lets the user reveal and hide the password", async () => {
    const user = userEvent.setup();
    renderLoginPage();
    const password = screen.getByLabelText("Password");

    expect(password).toHaveAttribute("type", "password");
    await user.click(screen.getByRole("button", { name: /show password/i }));
    expect(password).toHaveAttribute("type", "text");
    await user.click(screen.getByRole("button", { name: /hide password/i }));
    expect(password).toHaveAttribute("type", "password");
  });
});
