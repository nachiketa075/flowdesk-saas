import { motion, useReducedMotion } from "framer-motion";
import { CheckCircle2, ChevronRight, FileCheck2, FileSpreadsheet, PackageCheck, ReceiptText, ScanLine, UploadCloud, Zap, type LucideIcon } from "lucide-react";

import { fadeIn, fadeUp, staggerContainer } from "@/components/motion/variants";
import { brand } from "@/config/brand";
import { Reveal } from "./Reveal";

const workflows: { title: string; subtitle: string; steps: { icon: LucideIcon; label: string }[] }[] = [
  { title: "Spreadsheet import", subtitle: "From rows to ready-to-review records", steps: [
    { icon: FileSpreadsheet, label: "Excel / CSV" }, { icon: Zap, label: "Processing" },
    { icon: CheckCircle2, label: "Validation" }, { icon: PackageCheck, label: brand.name },
  ] },
  { title: "Document capture", subtitle: "From paper to structured information", steps: [
    { icon: ReceiptText, label: "Receipt / note" }, { icon: ScanLine, label: "OCR" },
    { icon: FileCheck2, label: "Structured data" }, { icon: PackageCheck, label: brand.name },
  ] },
];

export function SmartImportSection() {
  const reduceMotion = useReducedMotion();
  return (
    <section id="smart-import" aria-labelledby="smart-import-title" className="public-section import-section relative isolate overflow-hidden scroll-mt-20 px-5 py-20 text-slate-950 sm:px-8 sm:py-24">
      <div aria-hidden="true" className="import-grid pointer-events-none absolute inset-0 -z-10" />
      <div className="mx-auto max-w-7xl">
        <Reveal className="flex items-start justify-between gap-6 md:items-center">
          <div className="max-w-3xl">
            <span className="inline-flex items-center gap-2 rounded-full border border-blue-200 bg-white/80 px-3 py-1.5 text-xs font-semibold text-blue-700 shadow-sm"><span aria-hidden="true" className="h-1.5 w-1.5 rounded-full bg-blue-500" />Available now</span>
            <h2 id="smart-import-title" className="mt-5 text-balance text-3xl font-semibold tracking-tight sm:text-4xl">Smart Import, <span className="text-blue-600">without the busywork</span></h2>
            <p className="mt-4 leading-7 text-slate-600">A guided workflow for turning existing files and captured documents into structured {brand.name} records—with validation and review before anything is saved.</p>
          </div>
          <motion.div aria-hidden="true" initial={false} whileInView={reduceMotion ? {} : { y: [0, -7, 0] }} viewport={{ once: true }} transition={{ duration: 2.4, repeat: 1, ease: "easeInOut" }} className="import-cloud polished-border relative hidden h-28 w-28 shrink-0 items-center justify-center rounded-3xl bg-white/70 shadow-lg shadow-blue-900/5 md:flex">
            <UploadCloud className="h-12 w-12 text-blue-600" />
          </motion.div>
        </Reveal>
        <div className="mt-10 grid gap-6 xl:grid-cols-2">
          {workflows.map(({ title, subtitle, steps }, workflowIndex) => (
            <Reveal key={title} direction={workflowIndex % 2 === 0 ? "left" : "right"} delay={workflowIndex * 80} className="h-full">
              <article className="import-panel polished-border relative h-full rounded-3xl border border-blue-200/60 bg-white/85 p-5 sm:p-7">
                <div className="mb-7 flex items-start justify-between gap-4">
                  <div><h3 className="text-base font-semibold text-slate-900">{title}</h3><p className="mt-1 text-xs leading-5 text-slate-500">{subtitle}</p></div>
                  <span aria-hidden="true" className="rounded-lg bg-blue-50 px-2.5 py-1 text-[11px] font-semibold tabular-nums text-blue-600">0{workflowIndex + 1}</span>
                </div>
                <motion.ol className="grid grid-cols-1 gap-6 sm:grid-cols-4 sm:gap-4" initial={reduceMotion ? false : "hidden"} animate={reduceMotion ? "visible" : undefined} whileInView="visible" viewport={{ once: true, amount: 0.3 }} variants={reduceMotion ? undefined : staggerContainer}>
                  {steps.map(({ icon: Icon, label }, index) => (
                    <motion.li key={label} variants={reduceMotion ? fadeIn : fadeUp} className="workflow-step relative">
                      <div className="workflow-step-surface flex h-full items-center gap-4 rounded-2xl border border-blue-100 bg-gradient-to-b from-white to-blue-50/70 px-4 py-4 sm:flex-col sm:gap-2.5 sm:px-2 sm:py-5">
                        <motion.span className="workflow-step-icon flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-blue-600 shadow-sm ring-1 ring-blue-100" variants={reduceMotion ? {} : { hidden: { scale: 1 }, visible: { scale: [1, 1.12, 1], transition: { duration: 0.6, delay: index * 0.16 + 0.15 } } }}><Icon aria-hidden="true" className="h-5 w-5" /></motion.span>
                        <span className="text-xs font-medium leading-5 text-slate-700 sm:text-center">{label}</span>
                        <span aria-hidden="true" className="ml-auto text-[10px] font-medium tabular-nums text-blue-400 sm:ml-0">0{index + 1}</span>
                      </div>
                      {index < steps.length - 1 && <motion.span aria-hidden="true" className="workflow-connector pointer-events-none absolute -bottom-5 left-1/2 flex h-4 w-4 -translate-x-1/2 items-center justify-center text-blue-400 sm:-right-4 sm:bottom-auto sm:left-auto sm:top-1/2 sm:translate-x-0 sm:-translate-y-1/2" variants={reduceMotion ? {} : { hidden: { opacity: 0.3 }, visible: { opacity: [0.3, 1, 0.55], transition: { duration: 1.2, delay: index * 0.18 + 0.2 } } }}><ChevronRight className="h-4 w-4 rotate-90 sm:rotate-0" /></motion.span>}
                    </motion.li>
                  ))}
                </motion.ol>
              </article>
            </Reveal>
          ))}
        </div>
        <Reveal delay={100} className="mt-6"><p className="text-center text-xs leading-5 text-slate-500">Available today from the New Product screen in {brand.name}.</p></Reveal>
      </div>
    </section>
  );
}
