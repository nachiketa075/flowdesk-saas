import { motion, useReducedMotion } from "framer-motion";
import { BarChart3, CircleDollarSign, FileText, ShoppingCart } from "lucide-react";

import { fadeIn, fadeUp, staggerContainer } from "@/components/motion/variants";

export function BusinessWorkflow() {
  const reduceMotion = useReducedMotion();
  const item = reduceMotion ? fadeIn : fadeUp;

  return (
    <motion.div
      aria-label="Connected business workflow"
      className="business-workflow polished-border relative isolate overflow-hidden rounded-3xl border border-blue-200/70 p-5 sm:p-7"
      initial={reduceMotion ? false : "hidden"}
      animate={reduceMotion ? "visible" : undefined}
      whileInView="visible"
      viewport={{ once: true, amount: 0.25 }}
      variants={reduceMotion ? undefined : staggerContainer}
    >
      <div aria-hidden="true" className="import-grid pointer-events-none absolute inset-0 -z-10" />
      <motion.div variants={item} className="business-workflow-card polished-border relative rounded-2xl border border-blue-100 bg-white/95 p-5">
        <div className="flex items-center gap-3">
          <span className="business-workflow-icon flex h-11 w-11 shrink-0 items-center justify-center rounded-xl border border-blue-100 bg-blue-50 text-blue-600"><ShoppingCart aria-hidden="true" className="h-5 w-5" /></span>
          <div><p className="text-sm font-semibold text-slate-900">Order confirmed</p><p className="mt-1 text-xs leading-5 text-slate-500">Inventory updated automatically</p></div>
        </div>
      </motion.div>
      <WorkflowConnector reduced={Boolean(reduceMotion)} />
      <div className="grid grid-cols-2 gap-3">
        <motion.div variants={item} className="business-workflow-card relative rounded-2xl border border-indigo-200/80 bg-white/95 p-4 sm:p-5">
          <span className="business-workflow-icon flex h-10 w-10 items-center justify-center rounded-xl border border-indigo-100 bg-indigo-50 text-indigo-600"><FileText aria-hidden="true" className="h-5 w-5" /></span>
          <p className="mt-3 text-sm font-semibold text-slate-900">Invoice issued</p>
        </motion.div>
        <motion.div variants={item} className="business-workflow-card relative rounded-2xl border border-teal-200/80 bg-white/95 p-4 sm:p-5">
          <span className="business-workflow-icon flex h-10 w-10 items-center justify-center rounded-xl border border-teal-100 bg-teal-50 text-teal-600"><CircleDollarSign aria-hidden="true" className="h-5 w-5" /></span>
          <p className="mt-3 text-sm font-semibold text-slate-900">Payment linked</p>
        </motion.div>
      </div>
      <WorkflowConnector reduced={Boolean(reduceMotion)} delay={0.65} />
      <motion.div variants={item} className="business-workflow-card polished-border relative rounded-2xl border border-blue-200 bg-gradient-to-br from-white via-blue-50 to-indigo-50 p-5 text-center">
        <span className="business-workflow-icon mx-auto flex h-10 w-10 items-center justify-center rounded-xl border border-blue-100 bg-white text-blue-600 shadow-sm"><BarChart3 aria-hidden="true" className="h-5 w-5" /></span>
        <p className="mt-3 text-sm font-semibold text-slate-900">Reports update from real activity</p>
      </motion.div>
    </motion.div>
  );
}

function WorkflowConnector({ reduced, delay = 0.3 }: { reduced: boolean; delay?: number }) {
  return (
    <div aria-hidden="true" className="relative mx-auto h-8 w-px overflow-hidden bg-gradient-to-b from-blue-200 via-blue-300 to-indigo-200">
      <motion.span className="business-workflow-signal absolute -left-px top-0 h-2 w-[3px] rounded-full bg-blue-500" variants={reduced ? {} : { hidden: { opacity: 0, y: -8 }, visible: { opacity: [0, 1, 1, 0], y: [-8, 8, 22, 32], transition: { duration: 0.9, delay, repeat: 1, repeatDelay: 0.4, ease: "easeInOut" } } }} />
    </div>
  );
}
