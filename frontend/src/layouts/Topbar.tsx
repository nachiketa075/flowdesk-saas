import { LogOut, Menu, Moon, Search, Sun, UserCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";

import { Dropdown, DropdownItem } from "@/components/ui/Dropdown";
import { useAuth } from "@/context/AuthContext";
import { useTheme } from "@/context/ThemeContext";
import { useToast } from "@/context/ToastContext";
import { NotificationBell } from "@/features/notifications/NotificationBell";

interface TopbarProps {
  onMenuClick: () => void;
  onSearchClick: () => void;
}

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform ?? navigator.userAgent);

export function Topbar({ onMenuClick, onSearchClick }: TopbarProps) {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { success } = useToast();
  const navigate = useNavigate();

  const handleLogout = async () => {
    await logout();
    success("Signed out", "You have been logged out.");
    navigate("/login", { replace: true });
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 shrink-0 items-center justify-between border-b border-gray-200 bg-white/80 px-4 backdrop-blur dark:border-gray-800 dark:bg-gray-900/80 sm:px-6">
      <button
        onClick={onMenuClick}
        className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800 lg:hidden"
        aria-label="Open navigation menu"
      >
        <Menu className="h-5 w-5" />
      </button>

      <button
        onClick={onSearchClick}
        aria-label="Search FlowDesk"
        className="flex h-9 items-center gap-2 rounded-lg border border-gray-200 px-2.5 text-gray-400 hover:border-gray-300 hover:text-gray-500 dark:border-gray-700 dark:hover:border-gray-600 dark:hover:text-gray-400 sm:w-64 sm:justify-between sm:px-3"
      >
        <span className="flex items-center gap-2">
          <Search className="h-4 w-4 shrink-0" />
          <span className="hidden text-sm sm:inline">Search…</span>
        </span>
        <kbd className="hidden rounded border border-gray-200 px-1.5 py-0.5 text-[10px] font-medium sm:block dark:border-gray-700">
          {isMac ? "⌘ K" : "Ctrl K"}
        </kbd>
      </button>

      <div className="flex items-center gap-1.5">
        <button
          onClick={toggleTheme}
          className="rounded-lg p-2 text-gray-500 hover:bg-gray-100 dark:text-gray-400 dark:hover:bg-gray-800"
          aria-label="Toggle theme"
        >
          {theme === "light" ? <Moon className="h-[18px] w-[18px]" /> : <Sun className="h-[18px] w-[18px]" />}
        </button>

        <NotificationBell />

        <Dropdown
          trigger={({ toggle }) => (
            <button
              onClick={toggle}
              className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-gray-100 dark:hover:bg-gray-800"
            >
              <div className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-100 text-xs font-semibold text-brand-700 dark:bg-brand-500/20 dark:text-brand-300">
                {user?.full_name?.slice(0, 1).toUpperCase()}
              </div>
              <span className="hidden text-sm font-medium text-gray-700 dark:text-gray-200 sm:block">
                {user?.full_name}
              </span>
            </button>
          )}
        >
          {(close) => (
            <>
              <div className="border-b border-gray-100 px-3 py-2 dark:border-gray-800">
                <p className="text-sm font-medium text-gray-900 dark:text-gray-100">{user?.full_name}</p>
                <p className="text-xs text-gray-500 dark:text-gray-400">{user?.email}</p>
                <p className="mt-1 text-xs font-medium text-brand-600 dark:text-brand-400">{user?.role}</p>
              </div>
              <DropdownItem
                onClick={() => {
                  close();
                  navigate("/settings/profile");
                }}
              >
                <UserCircle className="h-4 w-4" /> Profile & password
              </DropdownItem>
              <DropdownItem
                onClick={() => {
                  close();
                  handleLogout();
                }}
                className="text-red-600 dark:text-red-400"
              >
                <LogOut className="h-4 w-4" /> Sign out
              </DropdownItem>
            </>
          )}
        </Dropdown>
      </div>
    </header>
  );
}
