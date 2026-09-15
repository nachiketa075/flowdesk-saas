import type { HTMLAttributes } from "react";
import clsx from "clsx";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={clsx(
        "rounded-2xl border border-gray-200/80 bg-gradient-to-b from-white to-gray-50/40 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-20px_rgba(15,23,42,0.35)]",
        "transition-[border-color,box-shadow,transform] duration-200 ease-out motion-reduce:transition-none",
        "hover:border-gray-300 hover:shadow-[0_20px_42px_-22px_rgba(15,23,42,0.48)]",
        "motion-safe:hover:-translate-y-0.5",
        // Dark tiles: a charcoal/navy surface distinct from the page background,
        // a violet-tinted hover glow instead of just a lighter border, so a card
        // reads as an elevated tile rather than blending into dark:bg-gray-950.
        "dark:border-white/[0.08] dark:bg-gradient-to-b dark:from-slate-900 dark:to-slate-950",
        "dark:shadow-[0_1px_0_rgba(255,255,255,0.03)_inset,0_12px_32px_-20px_rgba(0,0,0,0.6)]",
        "dark:hover:border-indigo-400/30 dark:hover:shadow-[0_0_0_1px_rgba(99,102,241,0.18),0_24px_48px_-20px_rgba(79,70,229,0.35)]",
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx("border-b border-gray-100 px-5 py-4 dark:border-white/[0.06]", className)} {...props} />;
}

export function CardTitle({ className, ...props }: HTMLAttributes<HTMLHeadingElement>) {
  return (
    <h3
      className={clsx("text-sm font-semibold text-gray-900 dark:text-gray-100", className)}
      {...props}
    />
  );
}

export function CardContent({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx("px-5 py-4", className)} {...props} />;
}
