import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PermissionRoute } from "./PermissionRoute";
import { ProtectedRoute } from "./ProtectedRoute";

const hasPermissionMock = vi.fn();
const authStateMock = vi.fn();

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => authStateMock(),
}));
vi.mock("@/context/ToastContext", () => ({
  useToast: () => ({ success: vi.fn(), error: vi.fn(), info: vi.fn() }),
}));

function renderRoute(initialEntry = "/users") {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route path="/dashboard" element={<div>Dashboard</div>} />
        <Route path="/customers" element={<div>Customers</div>} />
        <Route path="/access-restricted" element={<div>Access restricted</div>} />
        <Route element={<PermissionRoute permission="dashboard:read" />}>
          <Route path="/dashboard-guarded" element={<div>Dashboard</div>} />
        </Route>
        <Route element={<PermissionRoute permission="users:read" />}>
          <Route path="/users" element={<div>User administration</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("PermissionRoute", () => {
  beforeEach(() => {
    hasPermissionMock.mockReset();
    authStateMock.mockReset();
    authStateMock.mockReturnValue({ hasPermission: hasPermissionMock, logout: vi.fn() });
  });

  it("renders the protected page when permission is granted", () => {
    hasPermissionMock.mockReturnValue(true);
    renderRoute();

    expect(hasPermissionMock).toHaveBeenCalledWith("users:read");
    expect(screen.getByText("User administration")).toBeInTheDocument();
  });

  it("redirects to the dashboard when the user has dashboard:read", () => {
    hasPermissionMock.mockImplementation((code: string) => code === "dashboard:read");
    renderRoute();

    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.queryByText("User administration")).not.toBeInTheDocument();
  });

  it("redirects to the first accessible nav page when dashboard:read is missing", () => {
    hasPermissionMock.mockImplementation((code: string) => code === "customers:read");
    renderRoute();

    expect(screen.getByText("Customers")).toBeInTheDocument();
  });

  it("redirects to the stable access-restricted page when nothing is accessible", () => {
    hasPermissionMock.mockReturnValue(false);
    renderRoute();

    expect(screen.getByText("Access restricted")).toBeInTheDocument();
  });

  it("never redirects a denied dashboard route back to itself (no loop)", () => {
    hasPermissionMock.mockReturnValue(false);
    renderRoute("/dashboard-guarded");

    expect(screen.getByText("Access restricted")).toBeInTheDocument();
  });

  it("renders a stable access-restricted screen instead of a blank page when the resolved target is the current route", () => {
    hasPermissionMock.mockReturnValue(false);
    render(
      <MemoryRouter initialEntries={["/access-restricted"]}>
        <Routes>
          <Route element={<PermissionRoute permission="settings:read" />}>
            <Route path="/access-restricted" element={<div>Should never render</div>} />
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(screen.getByText("No accessible pages")).toBeInTheDocument();
    expect(screen.queryByText("Should never render")).not.toBeInTheDocument();
  });

  it("waits for authentication/permission resolution before deciding access — no premature redirect while loading", () => {
    authStateMock.mockReturnValue({ isAuthenticated: true, isLoading: true, hasPermission: hasPermissionMock, logout: vi.fn() });
    hasPermissionMock.mockReturnValue(false);

    render(
      <MemoryRouter initialEntries={["/users"]}>
        <Routes>
          <Route path="/dashboard" element={<div>Dashboard</div>} />
          <Route path="/access-restricted" element={<div>Access restricted</div>} />
          <Route element={<ProtectedRoute />}>
            <Route element={<PermissionRoute permission="users:read" />}>
              <Route path="/users" element={<div>User administration</div>} />
            </Route>
          </Route>
        </Routes>
      </MemoryRouter>,
    );

    expect(hasPermissionMock).not.toHaveBeenCalled();
    expect(screen.queryByText("User administration")).not.toBeInTheDocument();
    expect(screen.queryByText("Dashboard")).not.toBeInTheDocument();
    expect(screen.queryByText("Access restricted")).not.toBeInTheDocument();
  });
});
