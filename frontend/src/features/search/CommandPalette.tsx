import { useEffect, useRef, useState } from "react";
import type { KeyboardEvent as ReactKeyboardEvent } from "react";
import { useNavigate } from "react-router-dom";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import {
  AlertTriangle,
  Boxes,
  FileSignature,
  FileText,
  PackagePlus,
  Receipt,
  Search,
  ShoppingCart,
  Truck,
  Users,
  type LucideIcon,
} from "lucide-react";
import { createPortal } from "react-dom";
import clsx from "clsx";

import { modalVariants } from "@/components/motion/variants";
import { useAuth } from "@/context/AuthContext";
import { useGlobalSearch, MIN_QUERY_LENGTH } from "./hooks";
import { formatMoney } from "@/utils/currency";
import type { SearchResponse, SearchResultItem } from "@/types/search";

const DEBOUNCE_MS = 300;

const GROUPS: { key: keyof SearchResponse; label: string; icon: LucideIcon; permission: string }[] = [
  { key: "customers", label: "Customers", icon: Users, permission: "customers:read" },
  { key: "products", label: "Products", icon: Boxes, permission: "products:read" },
  { key: "orders", label: "Orders", icon: ShoppingCart, permission: "orders:read" },
  { key: "invoices", label: "Invoices", icon: FileText, permission: "invoices:read" },
  { key: "suppliers", label: "Suppliers", icon: Truck, permission: "suppliers:read" },
  { key: "quotations", label: "Quotations", icon: FileSignature, permission: "quotations:read" },
  { key: "expenses", label: "Expenses", icon: Receipt, permission: "expenses:read" },
  { key: "purchase_orders", label: "Purchase Orders", icon: PackagePlus, permission: "purchase_orders:read" },
];

const SEARCH_DESCRIPTION =
  "Search customers, products, orders, invoices, suppliers, quotations, expenses and purchase orders";

// Expenses has no detail route -- navigating there carries the matched
// expense number via router state so ExpensesPage can pre-fill its own
// search box and surface the same row, without inventing a new page.
function routeFor(item: SearchResultItem): { pathname: string; state?: { search: string } } {
  switch (item.type) {
    case "customer":
      return { pathname: `/customers/${item.id}` };
    case "product":
      return { pathname: `/products/${item.id}` };
    case "order":
      return { pathname: `/orders/${item.id}` };
    case "invoice":
      return { pathname: `/invoices/${item.id}` };
    case "supplier":
      return { pathname: `/suppliers/${item.id}` };
    case "quotation":
      return { pathname: `/quotations/${item.id}` };
    case "purchase_order":
      return { pathname: `/purchase-orders/${item.id}` };
    case "expense":
      return { pathname: "/expenses", state: { search: item.label } };
  }
}

interface CommandPaletteProps {
  isOpen: boolean;
  onClose: () => void;
}

export function CommandPalette({ isOpen, onClose }: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const reduceMotion = useReducedMotion();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const inputRef = useRef<HTMLInputElement>(null);
  const previousFocusRef = useRef<HTMLElement | null>(null);
  const debounceRef = useRef<number>();

  const { data, isFetching, isError, refetch } = useGlobalSearch(debouncedQuery);

  useEffect(() => {
    if (!isOpen) return;
    previousFocusRef.current = document.activeElement as HTMLElement | null;
    setQuery("");
    setDebouncedQuery("");
    setActiveIndex(0);
    const focusTimer = window.setTimeout(() => inputRef.current?.focus(), 10);
    return () => window.clearTimeout(focusTimer);
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    function handleKey(event: KeyboardEvent) {
      if (event.key === "Escape") { onClose(); return; }
    }
    document.addEventListener("keydown", handleKey);
    document.body.style.overflow = "hidden";
    return () => {
      document.removeEventListener("keydown", handleKey);
      document.body.style.overflow = "";
    };
  }, [isOpen, onClose]);

  function close() {
    onClose();
    previousFocusRef.current?.focus?.();
  }

  function handleQueryChange(value: string) {
    setQuery(value);
    window.clearTimeout(debounceRef.current);
    debounceRef.current = window.setTimeout(() => setDebouncedQuery(value), DEBOUNCE_MS);
  }

  const visibleGroups = GROUPS.filter((group) => hasPermission(group.permission));
  const flatResults: SearchResultItem[] = data
    ? visibleGroups.flatMap((group) => data[group.key])
    : [];

  function selectResult(item: SearchResultItem) {
    const { pathname, state } = routeFor(item);
    navigate(pathname, { state });
    close();
  }

  function handleInputKeyDown(event: ReactKeyboardEvent<HTMLInputElement>) {
    if (flatResults.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex((index) => Math.min(index + 1, flatResults.length - 1));
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex((index) => Math.max(index - 1, 0));
    } else if (event.key === "Enter") {
      event.preventDefault();
      const selected = flatResults[activeIndex];
      if (selected) selectResult(selected);
    }
  }

  const hasQuery = query.trim().length >= MIN_QUERY_LENGTH;
  let resultCursor = 0;

  return createPortal(
    <AnimatePresence>
      {isOpen && (
        <div className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[10vh] sm:pt-[14vh]">
          <motion.div
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.18 }}
            className="fixed inset-0 bg-black/40"
            onClick={close}
            aria-hidden="true"
          />
          <motion.div
            initial={reduceMotion ? { opacity: 0 } : "hidden"}
            animate={reduceMotion ? { opacity: 1 } : "visible"}
            exit={reduceMotion ? { opacity: 0 } : "exit"}
            variants={reduceMotion ? undefined : modalVariants}
            transition={reduceMotion ? { duration: 0.12 } : undefined}
            role="dialog"
            aria-modal="true"
            aria-label="Search FlowDesk"
            className="relative z-10 flex max-h-[70vh] w-full max-w-xl flex-col overflow-hidden rounded-2xl border border-gray-200 bg-white shadow-xl dark:border-white/[0.08] dark:bg-gradient-to-b dark:from-slate-900 dark:to-slate-950 dark:shadow-[0_0_0_1px_rgba(99,102,241,0.12),0_30px_60px_-20px_rgba(0,0,0,0.7)]"
          >
            <div className="flex items-center gap-2.5 border-b border-gray-100 px-4 py-3 dark:border-white/[0.06]">
              <Search className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
              <input
                ref={inputRef}
                type="text"
                aria-label={SEARCH_DESCRIPTION}
                placeholder="Search FlowDesk…"
                value={query}
                onChange={(event) => handleQueryChange(event.target.value)}
                onKeyDown={handleInputKeyDown}
                className="h-9 w-full min-w-0 bg-transparent text-sm text-gray-900 placeholder:text-gray-400 focus:outline-none dark:text-gray-100 dark:placeholder:text-gray-500"
              />
              <kbd className="hidden shrink-0 rounded border border-gray-200 px-1.5 py-0.5 text-[10px] font-medium text-gray-400 sm:block dark:border-gray-700">Esc</kbd>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto p-2">
              {!hasQuery ? (
                <p className="px-3 py-6 text-center text-sm text-gray-500 dark:text-gray-400">
                  {SEARCH_DESCRIPTION}.
                </p>
              ) : isError ? (
                <div className="flex flex-col items-center gap-2 px-3 py-6 text-center">
                  <AlertTriangle className="h-5 w-5 text-amber-500" aria-hidden="true" />
                  <p className="text-sm text-gray-600 dark:text-gray-300">Search is unavailable right now.</p>
                  <button type="button" onClick={() => refetch()} className="text-sm font-medium text-brand-600 hover:underline dark:text-brand-400">
                    Try again
                  </button>
                </div>
              ) : flatResults.length === 0 && !isFetching ? (
                <p className="px-3 py-6 text-center text-sm text-gray-500 dark:text-gray-400">No results found</p>
              ) : (
                <>
                  {visibleGroups.map((group) => {
                    const items = data?.[group.key] ?? [];
                    if (items.length === 0) return null;
                    const Icon = group.icon;
                    return (
                      <div key={group.key} className="mb-1">
                        <p className="px-3 pb-1 pt-2 text-[11px] font-semibold uppercase tracking-wide text-gray-400 dark:text-gray-500">
                          {group.label}
                        </p>
                        <ul role="list">
                          {items.map((item) => {
                            const index = resultCursor++;
                            const active = index === activeIndex;
                            return (
                              <li key={item.id}>
                                <button
                                  type="button"
                                  onMouseEnter={() => setActiveIndex(index)}
                                  onClick={() => selectResult(item)}
                                  className={clsx(
                                    "flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left",
                                    active ? "bg-brand-50 dark:bg-brand-500/10" : "hover:bg-gray-50 dark:hover:bg-gray-800/60",
                                  )}
                                >
                                  <Icon className="h-4 w-4 shrink-0 text-gray-400" aria-hidden="true" />
                                  <span className="min-w-0 flex-1">
                                    <span className="block truncate text-sm font-medium text-gray-900 dark:text-gray-100">{item.label}</span>
                                    {item.secondary && (
                                      <span className="block truncate text-xs text-gray-500 dark:text-gray-400">{item.secondary}</span>
                                    )}
                                  </span>
                                  {item.amount && item.currency && (
                                    <span className="shrink-0 text-xs font-medium text-gray-600 dark:text-gray-300">
                                      {formatMoney(item.amount, item.currency)}
                                    </span>
                                  )}
                                </button>
                              </li>
                            );
                          })}
                        </ul>
                      </div>
                    );
                  })}
                  {isFetching && (
                    <p className="px-3 py-2 text-center text-xs text-gray-400">Searching…</p>
                  )}
                </>
              )}
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>,
    document.body,
  );
}
