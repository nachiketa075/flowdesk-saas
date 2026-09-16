import "@testing-library/jest-dom/vitest";

// jsdom has no IntersectionObserver. Components that rely on one (the Reveal
// component, framer-motion's `whileInView`, used by the public Footer) need
// at least a stand-in that fires immediately, so tests render already-visible
// content instead of crashing with "IntersectionObserver is not defined".
class ImmediateIntersectionObserver implements IntersectionObserver {
  readonly root: Element | Document | null = null;
  readonly rootMargin: string = "0px";
  readonly thresholds: ReadonlyArray<number> = [0];
  constructor(private callback: IntersectionObserverCallback) {}
  observe(target: Element) {
    this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this);
  }
  unobserve() {}
  disconnect() {}
  takeRecords(): IntersectionObserverEntry[] {
    return [];
  }
}

if (typeof globalThis.IntersectionObserver === "undefined") {
  globalThis.IntersectionObserver = ImmediateIntersectionObserver as unknown as typeof IntersectionObserver;
}
