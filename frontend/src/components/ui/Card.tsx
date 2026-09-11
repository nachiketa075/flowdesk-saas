import type { HTMLAttributes } from "react";
import clsx from "clsx";

export function Card({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={clsx(
        "rounded-2xl border border-gray-200/80 bg-gradient-to-b from-white to-gray-50/40 shadow-[0_1px_2px_rgba(15,23,42,0.03),0_8px_24px_-20px_rgba(15,23,42,0.35)] transition-[border-color,box-shadow,transform] duration-200 hover:border-gray-300 hover:shadow-[0_20px_42px_-22px_rgba(15,23,42,0.48)] dark:border-gray-800 dark:from-gray-900 dark:to-gray-900/80 dark:hover:border-gray-700",
        className,
      )}
      {...props}
    />
  );
}

export function CardHeader({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
  return <div className={clsx("border-b border-gray-100 px-5 py-4 dark:border-gray-800", className)} {...props} />;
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
