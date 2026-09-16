import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import {
  ArrowRight, BarChart3, Boxes, Check,
  FileText, Menu, ShoppingCart, Sparkles, Users, X,
} from "lucide-react";
import clsx from "clsx";

import { useAuth } from "@/context/AuthContext";
import { Reveal } from "@/features/landing/Reveal";
import { FeatureGrid } from "@/features/landing/FeatureGrid";
import { BusinessWorkflow } from "@/features/landing/BusinessWorkflow";
import { SmartImportSection } from "@/features/landing/SmartImportSection";
import { Footer } from "@/components/Footer";
import { BrandLogo } from "@/components/BrandLogo";
import { BrandLink } from "@/components/BrandLink";
import { brand } from "@/config/brand";
import { usePageMeta } from "@/hooks/usePageMeta";

function DashboardPreview() {
  const bars = [42, 58, 46, 72, 62, 84, 76, 91, 82, 100, 94, 112];
  return (
    <div className="hero-preview relative mx-auto w-full max-w-[760px] text-left motion-reduce:animate-none">
      <div className="absolute -inset-5 -z-10 rounded-[2rem] bg-gradient-to-r from-blue-200/50 via-cyan-100/40 to-indigo-200/50 blur-2xl" />
      <div className="overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-[0_30px_80px_-30px_rgba(15,23,42,0.35)]">
        <div className="flex h-11 items-center justify-between border-b border-slate-100 px-4"><div className="flex items-center gap-1.5"><span className="h-2.5 w-2.5 rounded-full bg-rose-400" /><span className="h-2.5 w-2.5 rounded-full bg-amber-400" /><span className="h-2.5 w-2.5 rounded-full bg-emerald-400" /></div><span className="rounded-full bg-blue-50 px-2.5 py-1 text-[10px] font-medium text-blue-700">Product preview · Demo data</span></div>
        <div className="grid min-h-[350px] grid-cols-[54px_1fr] sm:grid-cols-[150px_1fr]">
          <div className="border-r border-slate-100 bg-slate-950 p-3 text-white"><div className="mb-7 flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500 text-xs font-bold">{brand.logoLetter}</span><span className="hidden text-xs font-semibold sm:block">{brand.name}</span></div><div className="space-y-2">{[BarChart3, Users, Boxes, ShoppingCart, FileText].map((Icon, index) => <div key={index} className={clsx("flex items-center gap-2 rounded-lg px-2 py-2", index === 0 ? "preview-active bg-white/10 text-white" : "text-slate-500")}><Icon className="h-3.5 w-3.5" /><span className="hidden text-[10px] sm:block">{["Overview", "Customers", "Inventory", "Orders", "Invoices"][index]}</span></div>)}</div></div>
          <div className="min-w-0 bg-slate-50/80 p-4 sm:p-6"><div className="flex items-center justify-between"><div><p className="text-xs font-semibold text-slate-900">Good morning, Maya</p><p className="mt-0.5 text-[9px] text-slate-400">Here’s how your business is doing.</p></div><span className="relative h-7 w-7 rounded-full bg-blue-100"><span className="absolute right-0 top-0 h-2 w-2 animate-soft-ping rounded-full bg-emerald-500 motion-reduce:animate-none" /></span></div>
            <div className="mt-5 grid grid-cols-2 gap-2 lg:grid-cols-4">{[["Revenue", "$24,820", "+12.4%"], ["Orders", "184", "+8.1%"], ["Invoices", "96", "12 due"], ["Low stock", "7", "Needs action"]].map(([label, value, detail]) => <div key={label} className="preview-tile rounded-lg border border-slate-100 bg-white p-3 shadow-sm"><p className="text-[8px] uppercase tracking-wide text-slate-400">{label}</p><p className="mt-1 text-sm font-semibold text-slate-900">{value}</p><p className={clsx("mt-1 text-[8px]", label === "Low stock" ? "text-amber-600" : "text-emerald-600")}>{detail}</p></div>)}</div>
            <div className="mt-3 grid gap-3 lg:grid-cols-[1.55fr_1fr]"><div className="rounded-lg border border-slate-100 bg-white p-4 shadow-sm"><div className="flex items-center justify-between"><p className="text-[10px] font-semibold text-slate-800">Revenue overview</p><span className="text-[8px] text-slate-400">Last 30 days</span></div><div className="mt-5 flex h-28 items-end gap-1.5">{bars.map((height, index) => <span key={index} className="chart-bar flex-1 rounded-t-sm bg-gradient-to-t from-blue-600 to-blue-400 motion-reduce:animate-none" style={{ height, animationDelay: `${260 + index * 25}ms` }} />)}</div></div><div className="rounded-lg border border-slate-100 bg-white p-4 shadow-sm"><p className="text-[10px] font-semibold text-slate-800">Recent activity</p><div className="mt-4 space-y-4">{[["Invoice paid", "Atlas Retail", "emerald"], ["Order confirmed", "North & Co.", "blue"], ["Low stock", "Canvas Tote", "amber"]].map(([title, text, tone]) => <div key={title} className="preview-row flex items-center gap-2"><span className={clsx("h-6 w-6 rounded-md", tone === "emerald" ? "bg-emerald-100" : tone === "blue" ? "bg-blue-100" : "bg-amber-100")} /><div><p className="text-[8px] font-medium text-slate-700">{title}</p><p className="text-[7px] text-slate-400">{text}</p></div></div>)}</div></div></div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function LandingPage() {
  const { isAuthenticated } = useAuth();
  usePageMeta(
    `${brand.name} — Run your business with clarity, not chaos`,
    `${brand.name} brings customers, inventory, orders, invoices, payments, and reports together in one connected workspace.`,
  );
  const [scrolled, setScrolled] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuToggle = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!menuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") { setMenuOpen(false); menuToggle.current?.focus(); }
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [menuOpen]);
  useEffect(() => { const onScroll = () => setScrolled(window.scrollY > 12); onScroll(); window.addEventListener("scroll", onScroll, { passive: true }); return () => window.removeEventListener("scroll", onScroll); }, []);
  useEffect(() => { const root = document.documentElement; const dark = root.classList.contains("dark"); root.classList.remove("dark"); return () => { root.classList.toggle("dark", dark); }; }, []);
  const appPath = isAuthenticated ? "/dashboard" : "/register";

  return <div className="public-page min-h-screen overflow-x-clip bg-white text-slate-950">
    <header className={clsx("fixed inset-x-0 top-0 z-50 border-b transition-all duration-300 motion-reduce:transition-none", scrolled ? "border-slate-200/80 bg-white/90 shadow-sm backdrop-blur-xl" : "border-transparent bg-white/60 backdrop-blur-sm")}>
      <nav className="landing-nav mx-auto flex h-16 max-w-7xl items-center justify-between px-5 sm:px-8" aria-label="Primary navigation"><BrandLink className="public-link"><BrandLogo /></BrandLink><div className="hidden items-center gap-8 md:flex"><a href="#features" className="text-sm text-slate-600 transition-colors hover:text-slate-950">Features</a><a href="#smart-import" className="text-sm text-slate-600 transition-colors hover:text-slate-950">Smart Import</a><a href="#why-businessos" className="text-sm text-slate-600 transition-colors hover:text-slate-950">Why {brand.name}</a></div><div className="hidden items-center gap-2 sm:flex"><Link to="/login" className="rounded-lg px-3 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-100">Sign in</Link><Link to={appPath} className="public-primary cta-button rounded-lg bg-blue-600 px-4 py-2 text-sm font-semibold text-white shadow-sm shadow-blue-600/20 transition hover:-translate-y-0.5 hover:bg-blue-700 active:translate-y-0 motion-reduce:transform-none">{isAuthenticated ? "Open app" : "Start free"}</Link></div><button ref={menuToggle} aria-controls="public-mobile-menu" onClick={() => setMenuOpen((open) => !open)} className="rounded-lg p-2 text-slate-600 hover:bg-slate-100 sm:hidden" aria-label="Toggle navigation" aria-expanded={menuOpen}>{menuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}</button></nav>
      {menuOpen && <div id="public-mobile-menu" className="border-t border-slate-100 bg-white px-5 py-4 sm:hidden"><div className="flex flex-col gap-3"><a href="#features" onClick={() => setMenuOpen(false)} className="text-sm font-medium text-slate-700">Features</a><a href="#smart-import" onClick={() => setMenuOpen(false)} className="text-sm font-medium text-slate-700">Smart Import</a><Link to="/login" className="text-sm font-medium text-slate-700">Sign in</Link><Link to={appPath} className="rounded-lg bg-blue-600 px-4 py-2 text-center text-sm font-semibold text-white">{isAuthenticated ? "Open app" : "Start free"}</Link></div></div>}
    </header>

    <main>
      <section className="landing-hero relative isolate overflow-hidden bg-[#FAFAFA] px-5 pb-20 pt-32 sm:px-8 sm:pb-28 sm:pt-40"><div className="hero-glow pointer-events-none absolute inset-x-0 top-0 -z-10 h-[700px] bg-[radial-gradient(circle_at_50%_15%,rgba(219,234,254,0.9),transparent_45%),radial-gradient(circle_at_10%_45%,rgba(224,231,255,0.65),transparent_32%),radial-gradient(circle_at_90%_40%,rgba(207,250,254,0.55),transparent_30%)]" /><div className="mx-auto max-w-7xl text-center"><div className="hero-copy mx-auto max-w-4xl"><div className="hero-eyebrow mx-auto inline-flex items-center gap-2 rounded-full border border-blue-200 bg-blue-50/80 px-3 py-1.5 text-xs font-semibold text-blue-700 motion-reduce:animate-none"><Sparkles className="h-3.5 w-3.5" />One workspace for your entire business</div><h1 className="hero-title mt-6 text-balance text-4xl font-semibold tracking-[-0.04em] text-slate-950 motion-reduce:animate-none sm:text-6xl lg:text-7xl"><span className="headline-mask"><span className="headline-line">Run your business</span></span>{" "}<span className="headline-mask"><span className="headline-line headline-line-later">with clarity, <span className="headline-accent text-blue-600">not chaos.</span></span></span></h1><p className="hero-text mx-auto mt-6 max-w-2xl text-base leading-7 text-slate-600 motion-reduce:animate-none sm:text-lg">{brand.name} brings customers, inventory, orders, invoices, payments, and reports together—so your team always knows what matters next.</p><div className="hero-actions mt-8 flex flex-col items-center justify-center gap-3 motion-reduce:animate-none sm:flex-row"><Link to={appPath} className="public-primary cta-button inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-blue-600 px-6 text-sm font-semibold text-white shadow-lg shadow-blue-600/20 transition hover:-translate-y-0.5 hover:bg-blue-700 active:translate-y-0 motion-reduce:transform-none">{isAuthenticated ? "Open your workspace" : "Start your workspace"}<ArrowRight className="h-4 w-4" /></Link><a href="#product" className="public-secondary inline-flex h-12 items-center justify-center rounded-xl border border-slate-300 bg-white px-6 text-sm font-semibold text-slate-700 transition hover:-translate-y-0.5 hover:border-slate-400 hover:shadow-md active:translate-y-0 motion-reduce:transform-none">See how it works</a></div><p className="hero-note mt-4 text-xs text-slate-500 motion-reduce:animate-none">No fictional platform statistics. Just the product, clearly explained.</p></div><div id="product" className="hero-product mx-auto mt-16 max-w-5xl motion-reduce:animate-none"><DashboardPreview /></div></div></section>

      <FeatureGrid />

      <section id="why-businessos" className="public-section scroll-mt-20 bg-stone-50 px-5 py-20 sm:px-8 sm:py-28"><div className="mx-auto grid max-w-7xl items-center gap-14 lg:grid-cols-2"><Reveal direction="left"><p className="text-sm font-semibold text-blue-600">Built around real workflows</p><h2 className="mt-3 text-3xl font-semibold tracking-tight sm:text-4xl">From today’s work to tomorrow’s decisions</h2><p className="mt-5 leading-7 text-slate-600">{brand.name} connects the full operating cycle. An order updates inventory, becomes an invoice, reconciles against payments, and flows into reports—without duplicating work.</p><div className="mt-7 space-y-4">{["Private workspace for every business", "The right access for every team member", "Accurate invoices and payment balances", "Reports built from your business activity"].map((item) => <div key={item} className="flex items-center gap-3 text-sm font-medium text-slate-700"><span className="flex h-6 w-6 items-center justify-center rounded-full bg-emerald-50 text-emerald-600"><Check className="h-3.5 w-3.5" /></span>{item}</div>)}</div></Reveal><Reveal direction="right" delay={100}><BusinessWorkflow /></Reveal></div></section>

      <SmartImportSection />

      <section className="public-section bg-slate-50 px-5 py-20 sm:px-8 sm:py-28"><Reveal className="relative mx-auto max-w-5xl overflow-hidden rounded-3xl bg-blue-600 px-6 py-14 text-center shadow-2xl shadow-slate-900/15 sm:px-12"><div className="absolute inset-0 z-0 bg-[radial-gradient(circle_at_50%_0%,rgba(37,99,235,0.3),transparent_55%)]" /><div className="relative z-10"><h2 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">Less chasing. More running your business.</h2><p className="mx-auto mt-4 max-w-xl text-blue-50">Build a connected workspace for your customers, products, operations, and finances.</p><Link to={appPath} className="public-primary cta-button mt-8 inline-flex h-12 items-center gap-2 rounded-xl bg-white px-6 text-sm font-semibold text-slate-950 transition hover:-translate-y-0.5 hover:bg-blue-50 active:translate-y-0 motion-reduce:transform-none">{isAuthenticated ? "Go to dashboard" : "Create your workspace"}<ArrowRight className="h-4 w-4" /></Link></div></Reveal></section>
    </main>
    <Footer />
  </div>;
}
