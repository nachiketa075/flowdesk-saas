import { describe, expect, it } from "vitest";

import { ACCESS_RESTRICTED_PATH, isRouteAccessible, isSafeInternalPath, resolveLandingPath, resolveRedirectTarget } from "./accessControl";

const OWNER_PERMISSIONS = new Set([
  "dashboard:read", "customers:read", "products:read", "suppliers:read", "inventory:read",
  "orders:read", "invoices:read", "payments:read", "reports:read", "notifications:read",
  "users:read", "audit_logs:read", "settings:read",
]);
const EMPLOYEE_PERMISSIONS = new Set(["products:read", "customers:read", "orders:read", "notifications:read"]);
const NO_PERMISSIONS = new Set<string>();

function has(permissions: Set<string>) {
  return (code: string) => permissions.has(code);
}

describe("resolveLandingPath", () => {
  it("prefers /dashboard when the user has dashboard:read", () => {
    expect(resolveLandingPath(has(OWNER_PERMISSIONS))).toBe("/dashboard");
  });

  it("falls back to the first accessible nav item in navigation order for a user without dashboard:read", () => {
    expect(resolveLandingPath(has(EMPLOYEE_PERMISSIONS))).toBe("/customers");
  });

  it("falls back to the stable access-restricted page when nothing is accessible", () => {
    expect(resolveLandingPath(has(NO_PERMISSIONS))).toBe(ACCESS_RESTRICTED_PATH);
  });
});

describe("isSafeInternalPath", () => {
  it("accepts a same-app path", () => {
    expect(isSafeInternalPath("/orders/123")).toBe(true);
  });

  it("rejects a protocol-relative path", () => {
    expect(isSafeInternalPath("//evil.com")).toBe(false);
  });

  it("rejects an absolute external URL", () => {
    expect(isSafeInternalPath("https://evil.com")).toBe(false);
  });

  it("rejects undefined/empty values", () => {
    expect(isSafeInternalPath(undefined)).toBe(false);
    expect(isSafeInternalPath("")).toBe(false);
  });
});

describe("isRouteAccessible", () => {
  it.each([
    ["/customers", "customers:read"],
    ["/products", "products:read"],
    ["/suppliers", "suppliers:read"],
    ["/inventory", "inventory:read"],
    ["/orders", "orders:read"],
    ["/payments", "payments:read"],
    ["/invoices", "invoices:read"],
  ])("denies %s without %s", (path) => {
    expect(isRouteAccessible(path, has(NO_PERMISSIONS))).toBe(false);
  });

  it.each([
    ["/customers", "customers:read"],
    ["/products", "products:read"],
    ["/suppliers", "suppliers:read"],
    ["/inventory", "inventory:read"],
    ["/orders", "orders:read"],
    ["/payments", "payments:read"],
    ["/invoices", "invoices:read"],
  ])("allows %s with %s", (path, permission) => {
    expect(isRouteAccessible(path, has(new Set([permission])))).toBe(true);
  });

  it("allows a permission-gated detail route the user has", () => {
    expect(isRouteAccessible("/invoices/abc-123", has(OWNER_PERMISSIONS))).toBe(true);
  });

  it("denies a permission-gated detail route the user lacks", () => {
    expect(isRouteAccessible("/customers/abc-123", has(new Set(["orders:read"])))).toBe(false);
  });

  it("does not let a similarly-named unknown path match a real module prefix", () => {
    expect(isRouteAccessible("/orders-export", has(OWNER_PERMISSIONS))).toBe(false);
  });

  it("treats a completely unknown path as inaccessible, not assumed accessible", () => {
    expect(isRouteAccessible("/some/unknown/path", has(OWNER_PERMISSIONS))).toBe(false);
  });

  it("allows /settings/profile even without settings:read", () => {
    expect(isRouteAccessible("/settings/profile", has(EMPLOYEE_PERMISSIONS))).toBe(true);
  });

  it("denies /settings (module root) without settings:read even though /settings/profile is free", () => {
    expect(isRouteAccessible("/settings", has(EMPLOYEE_PERMISSIONS))).toBe(false);
  });

  it("ignores query strings and hashes when matching", () => {
    expect(isRouteAccessible("/orders?status=OPEN#top", has(new Set(["orders:read"])))).toBe(true);
    expect(isRouteAccessible("/orders?status=OPEN#top", has(NO_PERMISSIONS))).toBe(false);
  });

  it("always allows the access-restricted page itself", () => {
    expect(isRouteAccessible(ACCESS_RESTRICTED_PATH, has(NO_PERMISSIONS))).toBe(true);
  });
});

describe("resolveRedirectTarget", () => {
  it("preserves an internal, accessible return-to destination", () => {
    expect(resolveRedirectTarget("/orders/55", has(EMPLOYEE_PERMISSIONS))).toBe("/orders/55");
  });

  it("falls back when the return-to destination is not accessible", () => {
    expect(resolveRedirectTarget("/invoices", has(EMPLOYEE_PERMISSIONS))).toBe("/customers");
  });

  it("falls back when the return-to destination is an external URL", () => {
    expect(resolveRedirectTarget("https://evil.com", has(OWNER_PERMISSIONS))).toBe("/dashboard");
  });

  it("falls back when no return-to destination was requested", () => {
    expect(resolveRedirectTarget(undefined, has(OWNER_PERMISSIONS))).toBe("/dashboard");
  });
});
