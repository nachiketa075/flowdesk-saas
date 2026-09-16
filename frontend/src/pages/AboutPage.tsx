import {
  ArrowRight, BarChart3, Bell, Boxes, ClipboardList, FileSignature,
  FileText, PackagePlus, Receipt, ShieldCheck, ShoppingCart, Truck, UserCog, Users,
} from "lucide-react";
import { Link } from "react-router-dom";

import { Reveal } from "@/features/landing/Reveal";
import { useAuth } from "@/context/AuthContext";
import { usePageMeta } from "@/hooks/usePageMeta";
import { PublicPageLayout } from "@/layouts/PublicPageLayout";
import { brand } from "@/config/brand";

const capabilities = [
  { icon: Users, label: "Customers" },
  { icon: Truck, label: "Suppliers" },
  { icon: Boxes, label: "Products" },
  { icon: ClipboardList, label: "Inventory" },
  { icon: ShoppingCart, label: "Orders" },
  { icon: FileSignature, label: "Quotations" },
  { icon: PackagePlus, label: "Purchase orders" },
  { icon: Receipt, label: "Expenses" },
  { icon: FileText, label: "Invoices" },
  { icon: BarChart3, label: "Reports" },
  { icon: Bell, label: "Notifications" },
  { icon: UserCog, label: "User management & RBAC" },
];

export function AboutPage() {
  const { isAuthenticated } = useAuth();
  usePageMeta(
    `About ${brand.name} — Business management, connected`,
    `${brand.name} is a connected workspace for running a small business: customers, inventory, orders, invoices, payments, and reports, all in one place.`,
  );
  const appPath = isAuthenticated ? "/dashboard" : "/register";

  return (
    <PublicPageLayout>
      <section className="public-section px-5 pb-16 pt-16 sm:px-8 sm:pt-24">
        <div className="mx-auto max-w-4xl text-center">
          <Reveal>
            <p className="section-label">About {brand.name}</p>
            <h1 className="mt-4 text-balance text-4xl font-semibold tracking-[-0.03em] text-slate-950 sm:text-5xl">
              One workspace for running your business, end to end.
            </h1>
            <p className="mx-auto mt-5 max-w-2xl text-base leading-7 text-slate-600 sm:text-lg">
              {brand.name} is a business management application. It replaces scattered spreadsheets and disconnected
              tools with a single place to manage customers, stock, sales, and money.
            </p>
          </Reveal>
        </div>
      </section>

      <section className="public-section bg-stone-50 px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto grid max-w-5xl gap-10 lg:grid-cols-2">
          <Reveal direction="left">
            <p className="section-label">What {brand.name} is</p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
              A connected system of record for daily operations
            </h2>
            <p className="mt-4 leading-7 text-slate-600">
              {brand.name} is a web application a small business signs into to manage the day-to-day work of
              running the business: who its customers and suppliers are, what it sells and has in stock, the
              orders moving through the pipeline, and the invoices and payments tied to them.
            </p>
          </Reveal>
          <Reveal direction="right" delay={80}>
            <p className="section-label">The problem it solves</p>
            <h2 className="mt-3 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
              Disconnected spreadsheets and tools
            </h2>
            <p className="mt-4 leading-7 text-slate-600">
              Without a shared system, customer details, stock counts, order status, and payment records tend to
              live in separate spreadsheets or notebooks that fall out of sync. {brand.name} keeps them in one
              place, so an order updates stock, becomes an invoice, and reconciles against payments automatically.
            </p>
          </Reveal>
        </div>
      </section>

      <section id="capabilities" className="public-section px-5 py-16 sm:px-8 sm:py-20">
        <div className="mx-auto max-w-5xl">
          <Reveal className="text-center">
            <p className="section-label">What you can manage</p>
            <h2 className="mt-3 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
              Every part of the operating cycle
            </h2>
          </Reveal>
          <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
            {capabilities.map(({ icon: Icon, label }, index) => (
              <Reveal key={label} delay={(index % 4) * 40}>
                <div className="public-card flex h-full flex-col items-start gap-3 rounded-2xl border border-slate-200/80 bg-white p-5 shadow-sm">
                  <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600">
                    <Icon aria-hidden="true" className="h-5 w-5" />
                  </span>
                  <p className="text-sm font-semibold text-slate-800">{label}</p>
                </div>
              </Reveal>
            ))}
          </div>
        </div>
      </section>

      <section className="public-section bg-stone-50 px-5 py-16 sm:px-8 sm:py-20">
        <Reveal className="mx-auto flex max-w-3xl flex-col items-center gap-4 text-center">
          <span className="flex h-11 w-11 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600">
            <ShieldCheck aria-hidden="true" className="h-5 w-5" />
          </span>
          <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
            Built for small businesses that want one connected workspace
          </h2>
          <p className="leading-7 text-slate-600">
            Every module in {brand.name} is scoped to your own business, with role-based access so each team
            member sees only what their role needs. The goal is simple: fewer places to look, and a clearer view
            of what is happening in the business right now.
          </p>
        </Reveal>
      </section>

      <section className="public-section px-5 py-16 sm:px-8 sm:py-20">
        <Reveal className="mx-auto flex max-w-3xl flex-col items-center gap-5 text-center">
          <h2 className="text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
            Ready to see it in your own workspace?
          </h2>
          <div className="flex flex-col items-center gap-3 sm:flex-row">
            <Link
              to={appPath}
              className="public-primary cta-button inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:-translate-y-0.5 hover:bg-blue-700 active:translate-y-0 motion-reduce:transform-none"
            >
              {isAuthenticated ? "Open your workspace" : "Start your workspace"}
              <ArrowRight className="h-4 w-4" />
            </Link>
            <Link
              to="/"
              className="public-secondary inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-700 transition hover:-translate-y-0.5 hover:border-slate-400 hover:shadow-md active:translate-y-0 motion-reduce:transform-none"
            >
              Back to home
            </Link>
          </div>
        </Reveal>
      </section>
    </PublicPageLayout>
  );
}
