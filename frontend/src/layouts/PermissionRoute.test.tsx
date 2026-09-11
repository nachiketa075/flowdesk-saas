import { render, screen } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { PermissionRoute } from "./PermissionRoute";

const hasPermissionMock = vi.fn();

vi.mock("@/context/AuthContext", () => ({
  useAuth: () => ({ hasPermission: hasPermissionMock }),
}));

function renderRoute() {
  return render(
    <MemoryRouter initialEntries={["/users"]}>
      <Routes>
        <Route path="/dashboard" element={<div>Dashboard</div>} />
        <Route element={<PermissionRoute permission="users.read" />}>
          <Route path="/users" element={<div>User administration</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("PermissionRoute", () => {
  beforeEach(() => hasPermissionMock.mockReset());

  it("renders the protected page when permission is granted", () => {
    hasPermissionMock.mockReturnValue(true);
    renderRoute();

    expect(hasPermissionMock).toHaveBeenCalledWith("users.read");
    expect(screen.getByText("User administration")).toBeInTheDocument();
  });

  it("redirects to the dashboard when permission is denied", () => {
    hasPermissionMock.mockReturnValue(false);
    renderRoute();

    expect(screen.getByText("Dashboard")).toBeInTheDocument();
    expect(screen.queryByText("User administration")).not.toBeInTheDocument();
  });
});
