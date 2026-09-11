import { NavLink } from "react-router-dom";
import clsx from "clsx";
import { motion, useReducedMotion } from "framer-motion";

import { useAuth } from "@/context/AuthContext";
import { BrandLink } from "@/components/BrandLink";
import { NAV_ITEMS } from "./nav";
import { brand } from "@/config/brand";

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

export function Sidebar({ isOpen, onClose }: SidebarProps) {
  const { hasPermission } = useAuth();
  const reduceMotion = useReducedMotion();
  const items = NAV_ITEMS.filter((item) => !item.permission || hasPermission(item.permission));

  return (
    <>
      {isOpen && (
        <div
          className="fixed inset-0 z-30 bg-black/30 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      <aside
        className={clsx(
          "fixed inset-y-0 left-0 z-40 flex w-64 flex-col border-r border-gray-200 bg-white transition-transform",
          "dark:border-gray-800 dark:bg-gray-900 lg:static lg:translate-x-0",
          isOpen ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <BrandLink onClick={onClose} className="flex h-16 shrink-0 items-center gap-2 rounded-none border-b border-gray-100 px-5 dark:border-gray-800">
          <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand-600 text-sm font-bold text-white">
            {brand.logoLetter}
          </div>
          <span className="text-base font-semibold tracking-tight text-gray-900 dark:text-gray-100">
            {brand.name}
          </span>
        </BrandLink>

        <nav className="flex-1 overflow-y-auto px-3 py-4 scrollbar-thin">
          <ul className="flex flex-col gap-0.5">
            {items.map((item) => (
              <li key={item.path} className="relative">
                <NavLink
                  to={item.path}
                  end={item.path === "/"}
                  onClick={onClose}
                  className={({ isActive }) =>
                    clsx(
                      "group relative z-10 flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-[color,transform] duration-150 motion-safe:hover:translate-x-[3px]",
                      isActive
                        ? "text-brand-700 dark:text-brand-400"
                        : "text-gray-600 hover:bg-gray-100 hover:text-gray-900 dark:text-gray-400 dark:hover:bg-gray-800 dark:hover:text-gray-100",
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      {isActive && (
                        <motion.span
                          layoutId="sidebar-active-indicator"
                          className="absolute inset-0 -z-10 rounded-lg bg-brand-50 dark:bg-brand-500/10"
                          transition={reduceMotion ? { duration: 0 } : { duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
                        />
                      )}
                      <item.icon className="h-4 w-4 shrink-0 transition-transform duration-150 motion-safe:group-hover:scale-110" />
                      {item.label}
                    </>
                  )}
                </NavLink>
              </li>
            ))}
          </ul>
        </nav>
      </aside>
    </>
  );
}
