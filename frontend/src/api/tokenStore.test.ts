import { afterEach, describe, expect, it, vi } from "vitest";

import {
  getAccessToken,
  notifyAuthFailure,
  setAccessToken,
  setOnAuthFailure,
} from "./tokenStore";

describe("tokenStore", () => {
  afterEach(() => {
    setAccessToken(null);
    setOnAuthFailure(null);
  });

  it("stores, replaces, and clears the in-memory access token", () => {
    expect(getAccessToken()).toBeNull();

    setAccessToken("first-token");
    expect(getAccessToken()).toBe("first-token");

    setAccessToken("replacement-token");
    expect(getAccessToken()).toBe("replacement-token");

    setAccessToken(null);
    expect(getAccessToken()).toBeNull();
  });

  it("notifies the registered auth failure handler", () => {
    const handler = vi.fn();
    setOnAuthFailure(handler);

    notifyAuthFailure();

    expect(handler).toHaveBeenCalledOnce();
  });

  it("does nothing when no auth failure handler is registered", () => {
    setOnAuthFailure(null);
    expect(() => notifyAuthFailure()).not.toThrow();
  });
});
