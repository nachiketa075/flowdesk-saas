import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { describe, expect, it, vi } from "vitest";

import { DashboardLayout } from "./DashboardLayout";

vi.mock("./Sidebar", () => ({ Sidebar: () => null }));
vi.mock("./Topbar", () => ({
  Topbar: ({ onSearchClick }: { onSearchClick: () => void }) => (
    <button onClick={onSearchClick}>Open search</button>
  ),
}));
vi.mock("@/components/Footer", () => ({ Footer: () => null }));
vi.mock("@/components/motion/PageTransition", () => ({ PageTransition: ({ children }: { children: React.ReactNode }) => <>{children}</> }));
vi.mock("@/features/search/CommandPalette", () => ({
  CommandPalette: ({ isOpen }: { isOpen: boolean }) => (isOpen ? <div role="dialog">Command palette open</div> : null),
}));

function renderLayout() {
  return render(
    <MemoryRouter initialEntries={["/dashboard"]}>
      <Routes>
        <Route element={<DashboardLayout />}>
          <Route path="/dashboard" element={<div>Dashboard content</div>} />
        </Route>
      </Routes>
    </MemoryRouter>,
  );
}

describe("DashboardLayout", () => {
  it("opens the command palette via the Topbar search trigger", async () => {
    const user = userEvent.setup();
    renderLayout();
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Open search" }));
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("opens the command palette with Ctrl+K", async () => {
    const user = userEvent.setup();
    renderLayout();
    await user.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("opens the command palette with Cmd+K (Meta)", async () => {
    const user = userEvent.setup();
    renderLayout();
    await user.keyboard("{Meta>}k{/Meta}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
  });

  it("toggles the palette closed on a second Ctrl+K", async () => {
    const user = userEvent.setup();
    renderLayout();
    await user.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    await user.keyboard("{Control>}k{/Control}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
