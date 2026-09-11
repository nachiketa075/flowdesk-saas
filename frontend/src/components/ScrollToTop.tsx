import { useEffect } from "react";
import { useLocation } from "react-router-dom";

/** Resets scroll position on every route change so arriving at a new path
 * (e.g. landing on "/" from elsewhere) never inherits a stale scroll offset. */
export function ScrollToTop() {
  const { pathname } = useLocation();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);

  return null;
}
