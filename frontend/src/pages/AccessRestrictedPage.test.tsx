import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { AccessRestrictedPage } from "./AccessRestrictedPage";

const logoutMock = vi.fn();
const toastSuccessMock = vi.fn();

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({ logout: logoutMock }),
}));
vi.mock("@/context/ToastContext", () => ({
  useToast: () => ({ success: toastSuccessMock, error: vi.fn(), info: vi.fn() }),
}));

function renderPage() {
  return render(
    <MemoryRouter initialEntries={["/access-restricted"]}>
      <Routes>
        <Route path="/access-restricted" element={<AccessRestrictedPage />} />
        <Route path="/login" element={<div>Login page</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("AccessRestrictedPage", () => {
  beforeEach(() => {
    logoutMock.mockReset();
    toastSuccessMock.mockReset();
    logoutMock.mockResolvedValue(undefined);
  });

  it("renders a stable access-restricted message", () => {
    renderPage();
    expect(screen.getByText("No accessible pages")).toBeInTheDocument();
  });

  it("logs the user out and returns to login", async () => {
    const user = userEvent.setup();
    renderPage();

    await user.click(screen.getByRole("button", { name: "Log out" }));

    expect(logoutMock).toHaveBeenCalled();
    expect(await screen.findByText("Login page")).toBeInTheDocument();
  });
});
