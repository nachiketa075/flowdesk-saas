import { forwardRef, useId } from "react";
import type { SelectHTMLAttributes } from "react";
import clsx from "clsx";

interface SelectProps extends SelectHTMLAttributes<HTMLSelectElement> {
  label?: string;
  error?: string;
}

export const Select = forwardRef<HTMLSelectElement, SelectProps>(
  ({ label, error, id, className, children, ...props }, ref) => {
    const generatedId = useId();
    const selectId = id ?? generatedId;

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label htmlFor={selectId} className="text-sm font-medium text-gray-700 dark:text-gray-300">
            {label}
          </label>
        )}
        <select
          ref={ref}
          id={selectId}
          aria-invalid={Boolean(error)}
          className={clsx(
            "h-10 rounded-lg border bg-white px-3 text-sm text-gray-900 shadow-sm transition-colors",
            "focus:outline-none focus:ring-2 focus:ring-brand-500/40",
            "dark:bg-gray-900 dark:text-gray-100",
            error
              ? "border-red-400 focus:border-red-500 dark:border-red-500"
              : "border-gray-300 focus:border-brand-500 dark:border-gray-700",
            className,
          )}
          {...props}
        >
          {children}
        </select>
        {error && <p className="text-xs font-medium text-red-600 dark:text-red-400">{error}</p>}
      </div>
    );
  },
);
Select.displayName = "Select";
