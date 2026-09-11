import { forwardRef, useState, type InputHTMLAttributes } from "react";
import { Eye, EyeOff } from "lucide-react";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";

interface AuthPasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, "type"> {
  id: string;
  label?: string;
  error?: string;
  hint?: string;
}

// Shared control; callers own validation and submission through react-hook-form.
export const AuthPasswordInput = forwardRef<HTMLInputElement, AuthPasswordInputProps>(
  ({ id, label = "Password", error, hint, ...props }, ref) => {
    const [showPassword, setShowPassword] = useState(false);
    const reduceMotion = useReducedMotion();
    return (
      <>
        <label htmlFor={id} className="text-sm font-medium text-gray-700">{label}</label>
        <div className="relative mt-1.5">
          <input
            {...props}
            ref={ref}
            id={id}
            type={showPassword ? "text" : "password"}
            placeholder="Enter your password"
            aria-invalid={Boolean(error)}
            aria-describedby={error ? `${id}-error` : hint ? `${id}-hint` : undefined}
            className={`h-12 w-full rounded-xl border bg-white px-3 pr-12 text-sm text-gray-900 shadow-sm transition-colors placeholder:text-gray-400 focus:outline-none focus:ring-2 focus:ring-blue-500/40 ${error ? "border-red-400 focus:border-red-500" : "border-gray-300 focus:border-blue-600"}`}
          />
          <button type="button" onClick={() => setShowPassword((visible) => !visible)} aria-label={`${showPassword ? "Hide" : "Show"} ${label.toLowerCase()}`} aria-pressed={showPassword} className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-blue-600">
            {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          </button>
        </div>
        <AnimatePresence initial={false}>
          {error && (
            <motion.p
              key="error"
              id={`${id}-error`}
              initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4, height: 0 }}
              animate={reduceMotion ? { opacity: 1 } : { opacity: 1, y: 0, height: "auto" }}
              exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: -4, height: 0 }}
              transition={{ duration: 0.18 }}
              className="mt-1.5 text-xs font-medium text-red-600"
            >
              {error}
            </motion.p>
          )}
        </AnimatePresence>
        {!error && hint && <p id={`${id}-hint`} className="mt-1.5 text-xs text-gray-500">{hint}</p>}
      </>
    );
  },
);
AuthPasswordInput.displayName = "AuthPasswordInput";
