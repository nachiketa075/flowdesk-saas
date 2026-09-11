import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";

import { BrandLogo } from "@/components/BrandLogo";
import { BrandLink } from "@/components/BrandLink";
import { brand } from "@/config/brand";

const productLinks = [["Dashboard", "/dashboard"], ["Inventory", "/inventory"], ["Orders", "/orders"], ["Invoices", "/invoices"]] as const;

export function Footer({ variant = "public" }: { variant?: "public" | "auth" | "app" }) {
  const reduceMotion = useReducedMotion();
  const year = new Date().getFullYear();

  if (variant !== "public") {
    return <motion.footer initial={{ opacity: 0, y: reduceMotion ? 0 : 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0.15 : 0.28 }} className={variant === "app" ? "border-t border-gray-200/80 px-4 py-3 dark:border-gray-800 sm:px-6 lg:px-8" : "border-t border-slate-200/80 py-4 text-center"}>
      <p className="text-xs text-slate-500 dark:text-slate-400">© {year} {brand.name}<span className="hidden sm:inline"> · Built for smarter business management.</span></p>
    </motion.footer>;
  }

  return <motion.footer initial={{ opacity: 0, y: reduceMotion ? 0 : 14 }} whileInView={{ opacity: 1, y: 0 }} viewport={{ once: true, amount: 0.15 }} transition={{ duration: reduceMotion ? 0.15 : 0.4, ease: [0.22, 1, 0.36, 1] }} className="border-t border-slate-200 bg-white px-5 py-10 sm:px-8 sm:py-12">
    <div className="mx-auto grid max-w-7xl gap-9 sm:grid-cols-2 lg:grid-cols-[1.5fr_1fr_1fr_1fr]">
      <div className="max-w-sm"><BrandLink className="public-link"><BrandLogo /></BrandLink><p className="mt-4 text-sm font-medium text-slate-700">Manage your business with clarity.</p><p className="mt-2 text-sm leading-6 text-slate-500">Customers, inventory, orders, invoices, and reports in one connected workspace.</p></div>
      <FooterColumn title="Product">{productLinks.map(([label, to]) => <Link key={to} to={to} className="public-link inline-block w-fit text-sm text-slate-500 transition-transform duration-150 hover:text-blue-700 motion-safe:hover:translate-x-0.5">{label}</Link>)}</FooterColumn>
      <FooterColumn title="Company"><span>About</span><span>Contact</span></FooterColumn>
      <FooterColumn title="Legal"><span>Privacy</span><span>Terms</span></FooterColumn>
    </div>
    <div className="mx-auto mt-9 max-w-7xl border-t border-slate-100 pt-5 text-xs text-slate-500">© {year} {brand.name}. All rights reserved.</div>
  </motion.footer>;
}

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return <div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-800">{title}</p><div className="mt-4 flex flex-col gap-2.5 text-sm text-slate-400">{children}</div></div>;
}
