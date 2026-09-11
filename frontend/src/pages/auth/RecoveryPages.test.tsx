import { act, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { forgotPassword, resetPassword } from "@/api/auth";
import { ToastProvider } from "@/context/ToastContext";
import { ForgotPasswordPage } from "./ForgotPasswordPage";
import { ResetPasswordPage } from "./ResetPasswordPage";

vi.mock("@/api/auth", () => ({ forgotPassword: vi.fn(), resetPassword: vi.fn() }));
vi.mock("@/context/AuthContext", () => ({ useAuth: () => ({ isAuthenticated: false }) }));

function renderRecovery(path = "/forgot-password") {
  return render(<MemoryRouter initialEntries={[path]}><ToastProvider><Routes>
    <Route path="/forgot-password" element={<ForgotPasswordPage />} />
    <Route path="/reset-password" element={<ResetPasswordPage />} />
    <Route path="/login" element={<h1>Sign in destination</h1>} />
    <Route path="/" element={<h1>Home destination</h1>} />
  </Routes></ToastProvider></MemoryRouter>);
}

async function fillReset(user: ReturnType<typeof userEvent.setup>, confirm = "StrongPass1") {
  await user.type(screen.getByLabelText("New password"), "StrongPass1");
  await user.type(screen.getByLabelText("Confirm password"), confirm);
}

describe("Account recovery", () => {
  beforeEach(() => vi.resetAllMocks());

  it("validates required and malformed recovery emails before sending", async () => {
    const user = userEvent.setup();
    renderRecovery();
    await user.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(await screen.findByText("Email is required")).toBeInTheDocument();
    expect(screen.getByLabelText("Email")).toHaveAccessibleDescription("Email is required");
    await user.type(screen.getByLabelText("Email"), "invalid");
    await user.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(await screen.findByText("Enter a valid email address")).toBeInTheDocument();
    expect(forgotPassword).not.toHaveBeenCalled();
  });

  it("sends the email, disables duplicate submission, and displays the private success message", async () => {
    let resolve!: () => void;
    vi.mocked(forgotPassword).mockReturnValue(new Promise(r => { resolve = r; }));
    const user = userEvent.setup();
    renderRecovery();
    await user.type(screen.getByLabelText("Email"), "owner@example.com");
    const submit = screen.getByRole("button", { name: "Send reset link" });
    await user.click(submit);
    expect(submit).toBeDisabled();
    await user.click(submit);
    expect(forgotPassword).toHaveBeenCalledExactlyOnceWith("owner@example.com");
    await act(async () => resolve());
    expect(await screen.findByRole("heading", { name: "Check your email" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("If an account exists for that address");
    await user.click(screen.getByRole("link", { name: "Back to sign in" }));
    expect(await screen.findByText("Sign in destination")).toBeInTheDocument();
  });

  it("keeps useful recovery API errors visible and allows retry", async () => {
    vi.mocked(forgotPassword).mockRejectedValue({ isAxiosError: true, response: { data: { error: { message: "Too many requests. Try again later." } } } });
    const user = userEvent.setup();
    renderRecovery();
    await user.type(screen.getByLabelText("Email"), "owner@example.com");
    await user.click(screen.getByRole("button", { name: "Send reset link" }));
    expect(await screen.findByRole("status")).toHaveTextContent("Too many requests. Try again later.");
    expect(screen.getByLabelText("Email")).toHaveValue("owner@example.com");
    await waitFor(() => expect(screen.getByRole("button", { name: "Send reset link" })).toBeEnabled());
  });

  it("handles missing reset tokens without calling the API", async () => {
    const user = userEvent.setup();
    renderRecovery("/reset-password");
    expect(screen.getByRole("alert")).toHaveTextContent("missing its token");
    expect(screen.queryByLabelText("New password")).not.toBeInTheDocument();
    await user.click(screen.getByRole("link", { name: "Request a new link" }));
    expect(await screen.findByRole("heading", { name: "Reset your password" })).toBeInTheDocument();
    expect(resetPassword).not.toHaveBeenCalled();
  });

  it("keeps password confirmation validation and error association", async () => {
    const user = userEvent.setup();
    renderRecovery("/reset-password?token=test-token");
    await fillReset(user, "Different1");
    await user.click(screen.getByRole("button", { name: "Update password" }));
    expect(await screen.findByText("Passwords do not match")).toBeInTheDocument();
    expect(screen.getByLabelText("Confirm password")).toHaveAccessibleDescription("Passwords do not match");
    expect(resetPassword).not.toHaveBeenCalled();
  });

  it.each([["short1", "Password must be at least 8 characters"], ["abcdefgh", "Password must contain at least one digit"], ["12345678", "Password must contain at least one letter"]])("keeps the password policy for %s", async (password, error) => {
    const user = userEvent.setup();
    renderRecovery("/reset-password?token=test-token");
    await user.type(screen.getByLabelText("New password"), password);
    await user.type(screen.getByLabelText("Confirm password"), password);
    await user.click(screen.getByRole("button", { name: "Update password" }));
    expect(await screen.findByText(error)).toBeInTheDocument();
    expect(resetPassword).not.toHaveBeenCalled();
  });

  it("toggles each password independently without changing the entered values", async () => {
    const user = userEvent.setup();
    renderRecovery("/reset-password?token=test-token");
    await fillReset(user);
    await user.click(screen.getByRole("button", { name: "Show new password" }));
    expect(screen.getByLabelText("New password")).toHaveAttribute("type", "text");
    expect(screen.getByLabelText("Confirm password")).toHaveAttribute("type", "password");
    await user.click(screen.getByRole("button", { name: "Show confirm password" }));
    expect(screen.getByLabelText("Confirm password")).toHaveAttribute("type", "text");
    expect(screen.getByLabelText("Confirm password")).toHaveValue("StrongPass1");
  });

  it("passes the token and password unchanged and retains the success redirect", async () => {
    let resolve!: () => void;
    vi.mocked(resetPassword).mockReturnValue(new Promise(r => { resolve = r; }));
    const user = userEvent.setup();
    renderRecovery("/reset-password?token=test-token");
    await fillReset(user);
    await user.click(screen.getByRole("button", { name: "Update password" }));
    expect(screen.getByRole("button", { name: "Update password" })).toBeDisabled();
    expect(resetPassword).toHaveBeenCalledExactlyOnceWith("test-token", "StrongPass1");
    await act(async () => resolve());
    expect(await screen.findByText("Sign in destination")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("You can now sign in with your new password.");
  });

  it("preserves expired-link errors without redirecting or clearing the form", async () => {
    vi.mocked(resetPassword).mockRejectedValue(new Error("This reset link is invalid or has expired"));
    const user = userEvent.setup();
    renderRecovery("/reset-password?token=expired");
    await fillReset(user);
    await user.click(screen.getByRole("button", { name: "Update password" }));
    expect(await screen.findByRole("status")).toHaveTextContent("This reset link is invalid or has expired");
    expect(screen.getByLabelText("New password")).toHaveValue("StrongPass1");
    expect(screen.getByRole("button", { name: "Update password" })).toBeEnabled();
  });

  it.each(["/forgot-password", "/reset-password?token=test-token", "/reset-password"])("provides home navigation on %s", async path => {
    const user = userEvent.setup();
    renderRecovery(path);
    await user.click(screen.getByRole("link", { name: "Back to home" }));
    expect(await screen.findByText("Home destination")).toBeInTheDocument();
  });
});
