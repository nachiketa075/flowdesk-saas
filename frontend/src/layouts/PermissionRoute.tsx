import { Navigate, Outlet, useLocation } from "react-router-dom";

import { useAuth } from "@/context/AuthContext";
import { AccessRestrictedPage } from "@/pages/AccessRestrictedPage";
import { resolveLandingPath } from "./accessControl";

interface PermissionRouteProps {
  permission: string;
}

/** UX-only gate: hides pages the user's role can't act on. The API enforces
 * the real boundary server-side regardless of what this allows through.
 *
 * The fallback is never hardcoded to /dashboard: that page is itself
 * permission-gated now, so a denial here always resolves to a page the
 * user's role can actually open. In the unreachable case where the resolved
 * target is this same route, render the stable access-restricted screen
 * directly instead of redirecting (never a blank screen, never a loop). */
export function PermissionRoute({ permission }: PermissionRouteProps) {
  const { hasPermission } = useAuth();
  const location = useLocation();

  if (!hasPermission(permission)) {
    const target = resolveLandingPath(hasPermission);
    if (target === location.pathname) return <AccessRestrictedPage />;
    return <Navigate to={target} replace />;
  }

  return <Outlet />;
}
