import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import * as authApi from "@/api/auth";
import { getAccessToken, setAccessToken } from "@/api/tokenStore";
import { AuthProvider, useAuth } from "@/context/AuthContext";
import { ToastProvider } from "@/context/ToastContext";
import { ProtectedRoute } from "@/layouts/ProtectedRoute";
import type { AuthTokenResponse } from "@/types/auth";
import { RegisterPage } from "./RegisterPage";

vi.mock("@/api/auth");

const payload = { business_name: "Acme Retail", full_name: "Alex Morgan", email: "alex@acme.com", password: "StrongPass1" };
const response: AuthTokenResponse = {
  access_token: "test-registration-token", token_type: "bearer", expires_in: 900,
  user: { id: "owner-1", business_id: "business-1", business_name: payload.business_name, business_currency: "USD", full_name: payload.full_name, email: payload.email, role: "OWNER", permissions: ["dashboard:read"], must_change_password: false },
};

function Dashboard() {
  const { user } = useAuth();
  return <h1>Dashboard for {user?.business_name}</h1>;
}

function renderRegister(initialPath = "/register") {
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <ToastProvider><AuthProvider>
        <Routes>
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/login" element={<h1>Login destination</h1>} />
          <Route path="/" element={<h1>Home destination</h1>} />
          <Route element={<ProtectedRoute />}><Route path="/dashboard" element={<Dashboard />} /></Route>
        </Routes>
      </AuthProvider></ToastProvider>
    </MemoryRouter>,
  );
}

async function fillForm(user: ReturnType<typeof userEvent.setup>, overrides: Partial<typeof payload> = {}) {
  const values = { ...payload, ...overrides };
  await user.type(screen.getByLabelText("Business name"), values.business_name);
  await user.type(screen.getByLabelText("Your full name"), values.full_name);
  await user.type(screen.getByLabelText("Email address"), values.email);
  await user.type(screen.getByLabelText("Password"), values.password);
}

describe("RegisterPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    setAccessToken(null);
    vi.mocked(authApi.refreshToken).mockRejectedValue(new Error("No session"));
  });

  it("renders the four existing fields with password guidance and autocomplete", async () => {
    await act(async () => { renderRegister(); });
    expect(screen.getByRole("heading", { name: "Create your account" })).toBeInTheDocument();
    expect(screen.getByLabelText("Business name")).toHaveAttribute("autocomplete", "organization");
    expect(screen.getByLabelText("Your full name")).toHaveAttribute("autocomplete", "name");
    expect(screen.getByLabelText("Email address")).toHaveAttribute("autocomplete", "email");
    expect(screen.getByLabelText("Password")).toHaveAttribute("autocomplete", "new-password");
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription("At least 8 characters, with a letter and a number");
    expect(screen.getByText(/Product preview.*Demo data/)).toBeInTheDocument();
  });

  it("shows associated errors for empty fields without making a registration request", async () => {
    const user = userEvent.setup();
    renderRegister();
    await user.click(screen.getByRole("button", { name: /Create account/ }));
    expect(await screen.findByText("Business name must be at least 2 characters")).toBeInTheDocument();
    expect(screen.getByLabelText("Business name")).toHaveAccessibleDescription("Business name must be at least 2 characters");
    expect(screen.getByLabelText("Your full name")).toHaveAccessibleDescription("Full name must be at least 2 characters");
    expect(screen.getByLabelText("Email address")).toHaveAccessibleDescription("Email is required");
    expect(screen.getByLabelText("Password")).toHaveAccessibleDescription("Password must be at least 8 characters");
    expect(authApi.register).not.toHaveBeenCalled();
  });

  it.each([
    ["short1", "Password must be at least 8 characters"],
    ["12345678", "Password must contain at least one letter"],
    ["password", "Password must contain at least one digit"],
  ])("preserves password policy for %s", async (password, message) => {
    const user = userEvent.setup();
    renderRegister();
    await fillForm(user, { password });
    await user.click(screen.getByRole("button", { name: /Create account/ }));
    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(authApi.register).not.toHaveBeenCalled();
  });

  it("rejects invalid email addresses", async () => {
    const user = userEvent.setup();
    renderRegister();
    await fillForm(user, { email: "not-an-email" });
    await user.click(screen.getByRole("button", { name: /Create account/ }));
    expect(await screen.findByText("Enter a valid email address")).toBeInTheDocument();
    expect(authApi.register).not.toHaveBeenCalled();
  });

  it("reveals and hides the password without losing its value or submitting", async () => {
    const user = userEvent.setup();
    renderRegister();
    const password = screen.getByLabelText("Password");
    await user.type(password, payload.password);
    await user.click(screen.getByRole("button", { name: "Show password" }));
    expect(password).toHaveAttribute("type", "text");
    expect(password).toHaveValue(payload.password);
    await user.click(screen.getByRole("button", { name: "Hide password" }));
    expect(password).toHaveAttribute("type", "password");
    expect(password).toHaveValue(payload.password);
    expect(authApi.register).not.toHaveBeenCalled();
  });

  it("submits the unchanged payload, disables while pending, authenticates and reaches the protected dashboard", async () => {
    let resolve!: (value: AuthTokenResponse) => void;
    vi.mocked(authApi.register).mockReturnValue(new Promise(r => { resolve = r; }));
    const user = userEvent.setup();
    renderRegister();
    await fillForm(user);
    const submit = screen.getByRole("button", { name: /Create account/ });
    await user.click(submit);
    expect(submit).toBeDisabled();
    await user.click(submit);
    expect(authApi.register).toHaveBeenCalledExactlyOnceWith(payload);
    await act(async () => resolve(response));
    expect(await screen.findByRole("heading", { name: "Dashboard for Acme Retail" })).toBeInTheDocument();
    expect(getAccessToken()).toBe(response.access_token);
  });

  it.each([
    [{ isAxiosError: true, response: { data: { error: { message: "Email already registered" } } } }, "Email already registered"],
    [new Error("Network Error"), "Network Error"],
  ])("preserves useful API and network errors: %s", async (error, message) => {
    vi.mocked(authApi.register).mockRejectedValue(error);
    const user = userEvent.setup();
    renderRegister();
    await fillForm(user);
    await user.click(screen.getByRole("button", { name: /Create account/ }));
    expect(await screen.findByRole("status")).toHaveTextContent(message);
    await waitFor(() => expect(screen.getByRole("button", { name: /Create account/ })).toBeEnabled());
    expect(screen.getByLabelText("Email address")).toHaveValue(payload.email);
    expect(getAccessToken()).toBeNull();
  });

  it.each([["Sign in", "Login destination"], ["Back to home", "Home destination"]])("navigates using %s", async (link, destination) => {
    const user = userEvent.setup();
    renderRegister();
    await user.click(screen.getByRole("link", { name: link }));
    expect(await screen.findByRole("heading", { name: destination })).toBeInTheDocument();
  });

  it("keeps the dashboard protected before registration", async () => {
    renderRegister("/dashboard");
    expect(await screen.findByRole("heading", { name: "Login destination" })).toBeInTheDocument();
    expect(getAccessToken()).toBeNull();
  });
});
