import type { ReactNode } from "react";
import { motion, useReducedMotion } from "framer-motion";
import clsx from "clsx";
import { pageEnter } from "./variants";

export function PageTransition({ children, className }: { children: ReactNode; className?: string }) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      className={clsx(className)}
      initial={reduceMotion ? { opacity: 0 } : "hidden"}
      animate={reduceMotion ? { opacity: 1 } : "visible"}
      variants={reduceMotion ? undefined : pageEnter}
      transition={reduceMotion ? { duration: 0.15 } : undefined}
    >
      {children}
    </motion.div>
  );
}
