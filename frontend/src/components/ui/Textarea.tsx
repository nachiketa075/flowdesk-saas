import { forwardRef, useId } from "react";
import type { TextareaHTMLAttributes } from "react";
import clsx from "clsx";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

interface TextareaProps extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  label?: string;
  error?: string;
  hint?: string;
}

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({ label, error, hint, id, className, rows = 5, ...props }, ref) => {
    const generatedId = useId();
    const reduceMotion = useReducedMotion();
    const textareaId = id ?? generatedId;
    const errorId = error ? `${textareaId}-error` : undefined;
    const hintId = hint ? `${textareaId}-hint` : undefined;

    return (
      <div className="flex flex-col gap-1.5">
        {label && (
          <label htmlFor={textareaId} className="text-sm font-medium text-gray-700 dark:text-gray-300">
            {label}
          </label>
        )}
        <textarea
          ref={ref}
          id={textareaId}
          rows={rows}
          aria-invalid={Boolean(error)}
          aria-describedby={errorId ?? hintId}
          className={clsx(
            "resize-y rounded-lg border bg-white px-3 py-2 text-sm text-gray-900 shadow-sm transition-colors",
            "placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-brand-500/40",
            "dark:bg-gray-900 dark:text-gray-100 dark:placeholder:text-gray-500",
            error
              ? "border-red-400 focus:border-red-500 dark:border-red-500"
              : "border-gray-300 focus:border-brand-500 dark:border-gray-700",
            className,
          )}
          {...props}
        />
        <AnimatePresence initial={false}>
          {error && (
            <motion.p
              key="error"
              id={errorId}
              role="alert"
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4, height: 0 }}
              animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, height: "auto" }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4, height: 0 }}
              transition={{ duration: 0.18 }}
              className="text-xs font-medium text-red-600 dark:text-red-400"
            >
              {error}
            </motion.p>
          )}
        </AnimatePresence>
        {!error && hint && (
          <p id={hintId} className="text-xs text-gray-500 dark:text-gray-400">
            {hint}
          </p>
        )}
      </div>
    );
  },
);
Textarea.displayName = "Textarea";
