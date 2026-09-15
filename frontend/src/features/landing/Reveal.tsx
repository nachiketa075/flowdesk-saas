import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import clsx from "clsx";
import { motion, useReducedMotion } from "framer-motion";

type RevealDirection = "up" | "left" | "right";

const OFFSET: Record<RevealDirection, { x: number; y: number }> = {
  up: { x: 0, y: 18 },
  left: { x: -28, y: 8 },
  right: { x: 28, y: 8 },
};

export function Reveal({
  children, className, delay = 0, direction = "up",
}: { children: ReactNode; className?: string; delay?: number; direction?: RevealDirection }) {
  const offset = OFFSET[direction];
  const ref = useRef<HTMLDivElement>(null);
  const startsVisible = typeof IntersectionObserver === "undefined" || window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches;
  const [visible, setVisible] = useState(Boolean(startsVisible));
  const [pending, setPending] = useState(false);
  const reduceMotion = useReducedMotion();

  useEffect(() => {
    const element = ref.current;
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)");
    if (!element || typeof IntersectionObserver === "undefined" || media?.matches) {
      setVisible(true);
      return;
    }
    setPending(true);
    const observer = new IntersectionObserver(([entry]) => {
      if (entry.isIntersecting) {
        setVisible(true);
        observer.disconnect();
      }
    }, { threshold: 0.12, rootMargin: "0px 0px -40px" });
    observer.observe(element);
    const onPreferenceChange = () => {
      if (media?.matches) { setVisible(true); observer.disconnect(); }
    };
    media?.addEventListener?.("change", onPreferenceChange);
    return () => { observer.disconnect(); media?.removeEventListener?.("change", onPreferenceChange); };
  }, []);

  return (
    <motion.div
      ref={ref}
      initial={false}
      animate={{
        opacity: visible ? 1 : 0,
        y: visible || reduceMotion ? 0 : offset.y,
        x: visible || reduceMotion ? 0 : offset.x,
      }}
      transition={{ duration: reduceMotion ? 0.15 : 0.5, delay: reduceMotion ? 0 : delay / 1000, ease: [0.22, 1, 0.36, 1] }}
      className={clsx("reveal", pending && "reveal-pending", visible && "reveal-visible", className)}
    >
      {children}
    </motion.div>
  );
}
