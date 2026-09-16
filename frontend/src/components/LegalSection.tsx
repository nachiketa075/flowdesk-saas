import type { ReactNode } from "react";

/** A single numbered section on a legal page (Privacy Policy / Terms of Service). */
export function LegalSection({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="border-t border-slate-100 py-7 first:border-t-0 first:pt-0">
      <h2 className="text-lg font-semibold tracking-tight text-slate-950">{title}</h2>
      <div className="mt-3 space-y-3 text-sm leading-7 text-slate-600">{children}</div>
    </section>
  );
}
