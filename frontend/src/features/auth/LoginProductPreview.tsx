import { BarChart3, Boxes, FileText, ShoppingCart, Users } from "lucide-react";
import clsx from "clsx";
import { brand } from "@/config/brand";

const bars = [38, 54, 45, 68, 59, 82, 73, 94, 86, 108];

export function LoginProductPreview() {
  return (
    <div className="auth-preview relative mx-auto w-full max-w-xl motion-reduce:animate-none" aria-label={`${brand.name} product preview with demo data`}>
      <div className="absolute -inset-5 -z-10 rounded-[2rem] bg-blue-300/20 blur-2xl" />
      <div className="overflow-hidden rounded-2xl border border-white/80 bg-white shadow-[0_28px_70px_-30px_rgba(30,64,175,0.45)]">
        <div className="flex h-9 items-center justify-between border-b border-slate-100 px-3">
          <div className="flex gap-1.5"><span className="h-2 w-2 rounded-full bg-rose-400" /><span className="h-2 w-2 rounded-full bg-amber-400" /><span className="h-2 w-2 rounded-full bg-emerald-400" /></div>
          <span className="rounded-full bg-blue-50 px-2 py-1 text-[8px] font-semibold text-blue-700">
            Product preview {"\u00b7"} Demo data
          </span>
        </div>
        <div className="grid min-h-[260px] grid-cols-[120px_minmax(0,1fr)]">
          <aside className="bg-slate-950 p-3 text-white">
            <div className="mb-5 flex items-center gap-2"><span className="flex h-7 w-7 items-center justify-center rounded-lg bg-blue-500 text-[10px] font-bold">{brand.logoLetter}</span><span className="text-[9px] font-semibold">{brand.name}</span></div>
            <div className="space-y-1.5">{[BarChart3, Users, Boxes, ShoppingCart, FileText].map((Icon, index) => <div key={index} className={clsx("flex items-center gap-2 rounded-md px-2 py-1.5", index === 0 ? "preview-active bg-white/10 text-white" : "text-slate-500")}><Icon className="h-3 w-3" /><span className="text-[8px]">{["Overview", "Customers", "Inventory", "Orders", "Invoices"][index]}</span></div>)}</div>
          </aside>
          <div className="min-w-0 bg-slate-50 p-4">
            <div><p className="text-[10px] font-semibold text-slate-900">Business overview</p><p className="text-[7px] text-slate-400">Everything that matters, in one place.</p></div>
            <div className="mt-3 grid grid-cols-4 gap-1.5">{[["Revenue", "$24,820", "+12.4%"], ["Orders", "184", "+8.1%"], ["Invoices", "96", "12 due"], ["Low stock", "7", "Action"]].map(([label, value, detail]) => <div key={label} className="preview-tile rounded-md border border-slate-100 bg-white p-2 shadow-sm"><p className="truncate text-[6px] uppercase text-slate-400">{label}</p><p className="mt-1 text-[10px] font-semibold text-slate-900">{value}</p><p className={clsx("mt-0.5 text-[6px]", label === "Low stock" ? "text-amber-600" : "text-emerald-600")}>{detail}</p></div>)}</div>
            <div className="mt-2.5 grid grid-cols-[1.5fr_1fr] gap-2"><div className="rounded-md border border-slate-100 bg-white p-3 shadow-sm"><div className="flex items-center justify-between"><p className="text-[8px] font-semibold text-slate-700">Revenue</p><span className="text-[6px] text-slate-400">30 days</span></div><div className="mt-3 flex h-20 items-end gap-1">{bars.map((height, index) => <span key={index} className="auth-chart-bar flex-1 rounded-t-sm bg-gradient-to-t from-blue-600 to-blue-400 motion-reduce:animate-none" style={{ height: height * 0.65, animationDelay: `${220 + index * 25}ms` }} />)}</div></div><div className="rounded-md border border-slate-100 bg-white p-3 shadow-sm"><p className="text-[8px] font-semibold text-slate-700">Recent activity</p><div className="mt-3 space-y-3">{[["Invoice paid", "Atlas Retail", "bg-emerald-100"], ["Order confirmed", "North & Co.", "bg-blue-100"], ["Low stock", "Canvas Tote", "bg-amber-100"]].map(([title, text, color]) => <div key={title} className="preview-row flex items-center gap-1.5"><span className={clsx("h-5 w-5 shrink-0 rounded", color)} /><div className="min-w-0"><p className="truncate text-[7px] font-medium text-slate-700">{title}</p><p className="truncate text-[6px] text-slate-400">{text}</p></div></div>)}</div></div></div>
          </div>
        </div>
      </div>
    </div>
  );
}
