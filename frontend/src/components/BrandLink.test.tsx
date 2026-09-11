import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, useLocation } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { Sidebar } from "@/layouts/Sidebar";
import { BrandLink } from "./BrandLink";
import { BrandLogo } from "./BrandLogo";

const useAuthMock = vi.fn();
vi.mock("@/context/AuthContext", () => ({ useAuth: () => useAuthMock() }));

function CurrentPath() {
  return <output aria-label="Current path">{useLocation().pathname}</output>;
}

function renderBrand(isAuthenticated: boolean, initialPath = "/login") {
  useAuthMock.mockReturnValue({ isAuthenticated, hasPermission: () => false });
  return render(
    <MemoryRouter initialEntries={[initialPath]}>
      <BrandLink><BrandLogo /></BrandLink>
      <CurrentPath />
    </MemoryRouter>,
  );
}

describe("BrandLink", () => {
  beforeEach(() => useAuthMock.mockReset());

  it("routes a logged-out user to the landing page", async () => {
    const user = userEvent.setup();
    renderBrand(false);
    const brand = screen.getByRole("link", { name: "FlowDesk home" });
    expect(brand).toHaveAttribute("href", "/");
    await user.click(brand);
    expect(screen.getByLabelText("Current path")).toHaveTextContent("/");
  });

  it("routes a logged-in user to the dashboard with the keyboard", async () => {
    const user = userEvent.setup();
    renderBrand(true);
    const brand = screen.getByRole("link", { name: "FlowDesk home" });
    expect(brand).toHaveAttribute("href", "/dashboard");
    await user.tab();
    expect(brand).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.getByLabelText("Current path")).toHaveTextContent("/dashboard");
  });

  it("routes the authenticated application brand to the dashboard", async () => {
    const user = userEvent.setup();
    useAuthMock.mockReturnValue({ isAuthenticated: true, hasPermission: () => false });
    render(
      <MemoryRouter initialEntries={["/customers"]}>
        <Sidebar isOpen onClose={vi.fn()} />
        <CurrentPath />
      </MemoryRouter>,
    );
    await user.click(screen.getByRole("link", { name: "FlowDesk home" }));
    expect(screen.getByLabelText("Current path")).toHaveTextContent("/dashboard");
  });

  describe("public brand already on the landing page", () => {
    beforeEach(() => {
      vi.spyOn(window, "scrollTo").mockImplementation(() => {});
    });
    afterEach(() => vi.restoreAllMocks());

    it("scrolls to the top instead of navigating when clicked", async () => {
      const user = userEvent.setup();
      renderBrand(false, "/");
      const brand = screen.getByRole("link", { name: "FlowDesk home" });

      await user.click(brand);

      expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0, behavior: "smooth" }));
      expect(screen.getByLabelText("Current path")).toHaveTextContent("/");
    });

    it("scrolls to the top with the keyboard too", async () => {
      const user = userEvent.setup();
      renderBrand(false, "/");
      await user.tab();
      await user.keyboard("{Enter}");

      expect(window.scrollTo).toHaveBeenCalledWith(expect.objectContaining({ top: 0, behavior: "smooth" }));
    });
  });

  it("is keyboard accessible for the public brand navigating from another page", async () => {
    const user = userEvent.setup();
    renderBrand(false, "/login");
    const brand = screen.getByRole("link", { name: "FlowDesk home" });
    await user.tab();
    expect(brand).toHaveFocus();
    await user.keyboard("{Enter}");
    expect(screen.getByLabelText("Current path")).toHaveTextContent("/");
  });
});
