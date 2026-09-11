import type { MouseEvent, ReactNode } from "react";
import { Link, useLocation } from "react-router-dom";
import { useReducedMotion } from "framer-motion";
import clsx from "clsx";

import { brand } from "@/config/brand";
import { useAuth } from "@/context/AuthContext";

export function BrandLink({ children, className, onClick }: {
  children: ReactNode;
  className?: string;
  onClick?: () => void;
}) {
  const { isAuthenticated } = useAuth();
  const { pathname } = useLocation();
  const reduceMotion = useReducedMotion();
  const alreadyHome = !isAuthenticated && pathname === "/";

  function handleClick(event: MouseEvent<HTMLAnchorElement>) {
    onClick?.();
    // Already on the landing page: there's nowhere to navigate to, so scroll
    // to the top instead of relying on a same-path Link click (which is a no-op).
    if (alreadyHome) {
      event.preventDefault();
      window.scrollTo({ top: 0, behavior: reduceMotion ? "auto" : "smooth" });
    }
  }

  return (
    <Link
      to={isAuthenticated ? "/dashboard" : "/"}
      aria-label={`${brand.name} home`}
      onClick={handleClick}
      className={clsx(
        "cursor-pointer rounded-xl focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600",
        className,
      )}
    >
      {children}
    </Link>
  );
}
