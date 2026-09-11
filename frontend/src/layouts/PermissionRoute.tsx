import { Navigate, Outlet } from "react-router-dom";

import { useAuth } from "@/context/AuthContext";

interface PermissionRouteProps {
  permission: string;
}

/** UX-only gate: hides pages the user's role can't act on. The API enforces
 * the real boundary server-side regardless of what this allows through. */
export function PermissionRoute({ permission }: PermissionRouteProps) {
  const { hasPermission } = useAuth();

  if (!hasPermission(permission)) {
    return <Navigate to="/dashboard" replace />;
  }

  return <Outlet />;
}
