import { useEffect } from "react";
import type { ReactNode } from "react";
import { Link } from "react-router-dom";

import { BrandLink } from "@/components/BrandLink";
import { BrandLogo } from "@/components/BrandLogo";
import { Footer } from "@/components/Footer";
import { PageTransition } from "@/components/motion/PageTransition";
import { useAuth } from "@/context/AuthContext";

const publicNavLinks = [
  { label: "Home", to: "/" },
  { label: "About", to: "/about" },
  { label: "Contact", to: "/contact" },
];

/**
 * Shared chrome for public, unauthenticated-friendly informational pages
 * (About, Contact, Privacy, Terms) so they share the landing page's header,
 * light theme, and footer instead of each reimplementing it. A signed-in
 * visitor keeps their session -- this layout never touches auth state, it
 * only reads it to decide what the header CTA should say.
 */
export function PublicPageLayout({ children }: { children: ReactNode }) {
  const { isAuthenticated } = useAuth();
  const appPath = isAuthenticated ? "/dashboard" : "/register";

  // Public informational pages are always presented in light mode, matching
  // the landing and auth pages -- restore whatever theme was active on unmount.
  useEffect(() => {
    const root = document.documentElement;
    const wasDark = root.classList.contains("dark");
    root.classList.remove("dark");
    return () => { root.classList.toggle("dark", wasDark); };
  }, []);

  return (
    <div className="public-page flex min-h-screen flex-col overflow-x-clip bg-white text-slate-950">
      <header className="border-b border-slate-200/80 bg-white/90 backdrop-blur-xl">
        <nav aria-label="Primary navigation" className="mx-auto flex h-16 max-w-7xl flex-wrap items-center justify-between gap-x-6 gap-y-2 px-5 sm:px-8">
          <BrandLink className="public-link shrink-0"><BrandLogo /></BrandLink>
          <div className="flex flex-wrap items-center gap-x-6 gap-y-1">
            {publicNavLinks.map((link) => (
              <Link key={link.to} to={link.to} className="public-link text-sm font-medium text-slate-600 transition-colors hover:text-slate-950">
                {link.label}
              </Link>
            ))}
          </div>
          <div className="flex shrink-0 items-center gap-2">
            {!isAuthenticated && (
              <Link to="/login" className="public-link rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100">
                Sign in
              </Link>
            )}
            <Link
              to={appPath}
              className="public-primary cta-button rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 transition hover:-translate-y-0.5 hover:bg-blue-700 active:translate-y-0 motion-reduce:transform-none"
            >
              {isAuthenticated ? "Open app" : "Start free"}
            </Link>
          </div>
        </nav>
      </header>

      <PageTransition className="flex-1">
        <main>{children}</main>
      </PageTransition>

      <Footer />
    </div>
  );
}
