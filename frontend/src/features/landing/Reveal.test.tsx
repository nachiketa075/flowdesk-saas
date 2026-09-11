import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { Reveal } from "./Reveal";

afterEach(() => vi.unstubAllGlobals());

it("reveals once and disconnects instead of replaying on scroll", () => {
  let notify!: IntersectionObserverCallback;
  const disconnect = vi.fn();
  vi.stubGlobal("IntersectionObserver", class {
    constructor(callback: IntersectionObserverCallback) { notify = callback; }
    observe() {}
    disconnect = disconnect;
  });
  const { container, unmount } = render(<Reveal><h2>Connected work</h2></Reveal>);
  expect(container.firstChild).toHaveClass("reveal-pending");
  act(() => notify([{ isIntersecting: true } as IntersectionObserverEntry], {} as IntersectionObserver));
  expect(container.firstChild).toHaveClass("reveal-visible");
  expect(disconnect).toHaveBeenCalledOnce();
  act(() => notify([{ isIntersecting: false } as IntersectionObserverEntry], {} as IntersectionObserver));
  expect(container.firstChild).toHaveClass("reveal-visible");
  unmount();
  expect(disconnect).toHaveBeenCalledTimes(2);
});

it("shows content immediately with reduced motion without installing an observer", () => {
  const observer = vi.fn();
  vi.stubGlobal("IntersectionObserver", observer);
  vi.stubGlobal("matchMedia", vi.fn(() => ({ matches: true })));
  const { container } = render(<Reveal><h2>Connected work</h2></Reveal>);
  expect(screen.getByText("Connected work")).toBeVisible();
  expect(container.firstChild).toHaveClass("reveal-visible");
  expect(container.firstChild).not.toHaveClass("reveal-pending");
  expect(observer).not.toHaveBeenCalled();
});

it("leaves content accessible if IntersectionObserver is unavailable", () => {
  vi.stubGlobal("IntersectionObserver", undefined);
  const { container } = render(<Reveal><h2>Connected work</h2></Reveal>);
  expect(container.firstChild).toHaveClass("reveal-visible");
  expect(container.firstChild).not.toHaveClass("reveal-pending");
});
