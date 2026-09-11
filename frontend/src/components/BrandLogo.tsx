import clsx from "clsx";
import { brand } from "@/config/brand";

export function BrandLogo({ className, compact = false, inverse = false }: {
  className?: string;
  compact?: boolean;
  inverse?: boolean;
}) {
  return (
    <span className={clsx("inline-flex shrink-0 items-center gap-2.5", className)}>
      <span aria-hidden="true" className={clsx("flex shrink-0 items-center justify-center rounded-xl bg-blue-600 font-bold text-white shadow-lg shadow-blue-600/20", compact ? "h-7 w-7 text-xs" : "h-9 w-9 text-sm")}>
        {brand.logoLetter}
      </span>
      <span className={clsx("font-semibold tracking-tight", compact ? "text-xs" : "text-lg", inverse ? "text-white" : "text-slate-950")}>{brand.name}</span>
    </span>
  );
}
