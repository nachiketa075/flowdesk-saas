import type { ReactNode } from "react";
import { Github } from "lucide-react";
import { motion, useReducedMotion } from "framer-motion";
import { Link } from "react-router-dom";

import { BrandLogo } from "@/components/BrandLogo";
import { BrandLink } from "@/components/BrandLink";
import { brand } from "@/config/brand";

const productLinks = [
  ["Dashboard", "/dashboard"],
  ["Customers", "/customers"],
  ["Inventory", "/inventory"],
  ["Orders", "/orders"],
  ["Invoices", "/invoices"],
  ["Reports", "/reports"],
] as const;

const companyLinks = [
  ["About Us", "/about"],
  ["Contact Us", "/contact"],
] as const;

const legalLinks = [
  ["Privacy Policy", "/privacy"],
  ["Terms of Service", "/terms"],
] as const;

const footerLinkClass = "public-link inline-block w-fit text-sm text-slate-500 transition-transform duration-150 hover:text-blue-700 motion-safe:hover:translate-x-0.5";

export function Footer({ variant = "public" }: { variant?: "public" | "auth" | "app" }) {
  const reduceMotion = useReducedMotion();
  const currentYear = new Date().getFullYear();

  if (variant !== "public") {
    return <motion.footer initial={{ opacity: 0, y: reduceMotion ? 0 : 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: reduceMotion ? 0.15 : 0.28 }} className={variant === "app" ? "border-t border-gray-200/80 px-4 py-3 dark:border-gray-800 sm:px-6 lg:px-8" : "border-t border-slate-200/80 py-4 text-center"}>
      <p className="text-xs text-slate-500 dark:text-slate-400">© {currentYear} {brand.name}<span className="hidden sm:inline"> · Built for smarter business management.</span></p>
    </motion.footer>;
  }

  return (
    <motion.footer
      initial={{ opacity: 0, y: reduceMotion ? 0 : 14 }}
      whileInView={{ opacity: 1, y: 0 }}
      viewport={{ once: true, amount: 0.15 }}
      transition={{ duration: reduceMotion ? 0.15 : 0.4, ease: [0.22, 1, 0.36, 1] }}
      className="border-t border-slate-200 bg-white px-5 py-12 sm:px-8 sm:py-14"
    >
      <div className="mx-auto grid max-w-7xl gap-10 sm:grid-cols-2 lg:grid-cols-[1.7fr_1fr_1fr_1fr]">
        <div className="max-w-sm">
          <BrandLink className="public-link"><BrandLogo /></BrandLink>
          <p className="mt-4 text-sm font-medium text-slate-700">Manage your business with clarity.</p>
          <p className="mt-2 text-sm leading-6 text-slate-500">
            {brand.name} brings customers, suppliers, products, inventory, orders, invoices, payments, and reports
            together in one connected workspace, so every part of your business stays in sync.
          </p>
        </div>
        <FooterColumn title="Product">
          {productLinks.map(([label, to]) => <Link key={to} to={to} className={footerLinkClass}>{label}</Link>)}
        </FooterColumn>
        <FooterColumn title="Company">
          {companyLinks.map(([label, to]) => <Link key={to} to={to} className={footerLinkClass}>{label}</Link>)}
        </FooterColumn>
        <FooterColumn title="Legal">
          {legalLinks.map(([label, to]) => <Link key={to} to={to} className={footerLinkClass}>{label}</Link>)}
        </FooterColumn>
      </div>

      <div className="mx-auto mt-10 flex max-w-7xl flex-col gap-3 border-t border-slate-100 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
        <p>© {currentYear} {brand.name}. All rights reserved.</p>
        <a
          href="https://github.com/nachiketa075"
          target="_blank"
          rel="noopener noreferrer"
          className="public-link inline-flex w-fit items-center gap-1.5 text-slate-500 transition-colors hover:text-blue-700"
        >
          <Github aria-hidden="true" className="h-3.5 w-3.5" />
          Built by Nachiketa Kashyap
        </a>
      </div>
    </motion.footer>
  );
}

function FooterColumn({ title, children }: { title: string; children: ReactNode }) {
  return <div><p className="text-xs font-semibold uppercase tracking-[0.12em] text-slate-800">{title}</p><div className="mt-4 flex flex-col gap-2.5 text-sm text-slate-400">{children}</div></div>;
}
