import { NAV_ITEMS } from "./nav";

interface RoutePermissionRule {
  prefix: string;
  permission?: string;
}

export const ACCESS_RESTRICTED_PATH = "/access-restricted";

/** Routes that exist in App.tsx but have no nav entry and carry no permission
 * requirement. Listed before the nav-derived rules below so a free sub-route
 * (e.g. /settings/profile) never inherits its parent module's permission
 * (e.g. /settings -> settings:read). */
const ROUTE_EXCEPTIONS: RoutePermissionRule[] = [
  { prefix: "/settings/profile" },
  { prefix: ACCESS_RESTRICTED_PATH },
];

/** Derived from NAV_ITEMS instead of hand-duplicated: this is the same
 * permission every sidebar link and every App.tsx route guard already uses,
 * so there is exactly one place a module's required permission is defined
 * and this list can't silently drift from it. */
const ROUTE_PERMISSIONS: RoutePermissionRule[] = [
  ...ROUTE_EXCEPTIONS,
  ...NAV_ITEMS.map((item) => ({ prefix: item.path, permission: item.permission })),
];

function pathnameOnly(path: string): string {
  return path.split(/[?#]/)[0];
}

/** Rejects anything that isn't a same-app path: protocol-relative ("//evil.com"),
 * absolute URLs, or empty values can never be used as a post-login redirect. */
export function isSafeInternalPath(path: string | undefined | null): path is string {
  return typeof path === "string" && path.startsWith("/") && !path.startsWith("//");
}

/** An unknown path (no matching rule at all) is never assumed accessible —
 * only a path that resolves to a known route (a nav module, or one of the
 * free exceptions above) can grant access without an explicit permission.
 * Query strings and hashes are stripped before matching. */
export function isRouteAccessible(path: string, hasPermission: (code: string) => boolean): boolean {
  const pathname = pathnameOnly(path);
  const rule = ROUTE_PERMISSIONS.find((entry) => pathname === entry.prefix || pathname.startsWith(`${entry.prefix}/`));
  if (!rule) return false;
  return !rule.permission || hasPermission(rule.permission);
}

/** The one place that decides where an authenticated user should land: prefer
 * the dashboard, otherwise the first nav item their role can actually open,
 * otherwise the stable "nothing accessible" page. No per-role destination
 * lists — this reads the same navigation config and permission rules every
 * other part of the app already uses. */
export function resolveLandingPath(hasPermission: (code: string) => boolean): string {
  if (hasPermission("dashboard:read")) return "/dashboard";
  const item = NAV_ITEMS.find((entry) => entry.path !== "/dashboard" && (!entry.permission || hasPermission(entry.permission)));
  return item?.path ?? ACCESS_RESTRICTED_PATH;
}

export function resolveRedirectTarget(requestedPath: string | undefined | null, hasPermission: (code: string) => boolean): string {
  if (isSafeInternalPath(requestedPath) && isRouteAccessible(requestedPath, hasPermission)) {
    return requestedPath;
  }
  return resolveLandingPath(hasPermission);
}
