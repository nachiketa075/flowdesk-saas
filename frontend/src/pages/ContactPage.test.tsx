import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ContactPage } from "./ContactPage";

const useAuthMock = vi.fn();
vi.mock("@/context/AuthContext", () => ({ useAuth: () => useAuthMock() }));

function renderPage() {
  return render(
    <MemoryRouter>
      <ContactPage />
    </MemoryRouter>,
  );
}

describe("ContactPage", () => {
  beforeEach(() => {
    useAuthMock.mockReturnValue({ isAuthenticated: false });
  });

  it("shows a direct mailto link to the support address", () => {
    renderPage();
    const links = screen.getAllByRole("link", { name: "nachiketa075@gmail.com" });
    expect(links[0]).toHaveAttribute("href", "mailto:nachiketa075@gmail.com");
  });

  it("shows accessible validation errors instead of submitting an incomplete form", async () => {
    const user = userEvent.setup();
    renderPage();
    await user.click(screen.getByRole("button", { name: "Send message" }));

    expect(await screen.findByText("Name must be at least 2 characters")).toBeInTheDocument();
    expect(screen.getByText("Email is required")).toBeInTheDocument();
    expect(screen.getByText("Subject must be at least 3 characters")).toBeInTheDocument();
    expect(screen.getByText("Message must be at least 10 characters")).toBeInTheDocument();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("never claims the message was sent to a server, and explains the mailto behavior up front", () => {
    renderPage();
    expect(screen.getByText(/does not send this form to a server/i)).toBeInTheDocument();
    expect(screen.getByText(/opens your email application/i)).toBeInTheDocument();
  });

  it("builds a mailto link with the entered subject and message on valid submission", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.type(screen.getByLabelText("Name"), "Ava Turner");
    await user.type(screen.getByLabelText("Email address"), "ava@example.com");
    await user.type(screen.getByLabelText("Subject"), "Question about invoices");
    await user.type(screen.getByLabelText("Message"), "Can invoices be exported as PDF?");
    await user.click(screen.getByRole("button", { name: "Send message" }));

    const status = await waitFor(() => screen.getByRole("status"));
    expect(status).toHaveTextContent(/email application should now be opening/i);
    expect(status).toHaveTextContent("nachiketa075@gmail.com");

    const openLink = screen.getByRole("link", { name: "Open your email app" });
    const href = openLink.getAttribute("href")!;
    expect(href.startsWith("mailto:nachiketa075@gmail.com?")).toBe(true);
    expect(href).toContain("subject=Question%20about%20invoices");
    expect(decodeURIComponent(href)).toContain("Can invoices be exported as PDF?");
  });
});
