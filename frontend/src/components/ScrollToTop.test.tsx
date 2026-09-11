import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes, useNavigate } from "react-router-dom";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { ScrollToTop } from "./ScrollToTop";

function Page({ label, to }: { label: string; to?: string }) {
  const navigate = useNavigate();
  return (
    <div>
      <p>{label}</p>
      {to && (
        <button type="button" onClick={() => navigate(to)}>
          Go
        </button>
      )}
    </div>
  );
}

describe("ScrollToTop", () => {
  beforeEach(() => {
    vi.spyOn(window, "scrollTo").mockImplementation(() => {});
  });

  it("resets scroll position on arrival and on every subsequent route change", async () => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={["/a"]}>
        <ScrollToTop />
        <Routes>
          <Route path="/a" element={<Page label="Page A" to="/" />} />
          <Route path="/" element={<Page label="Landing" />} />
        </Routes>
      </MemoryRouter>,
    );

    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
    vi.mocked(window.scrollTo).mockClear();

    await user.click(screen.getByRole("button", { name: "Go" }));

    expect(screen.getByText("Landing")).toBeInTheDocument();
    expect(window.scrollTo).toHaveBeenCalledWith(0, 0);
  });
});
