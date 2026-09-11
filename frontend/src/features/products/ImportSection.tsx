import { FileSpreadsheet, ScanLine } from "lucide-react";
import type { LucideIcon } from "lucide-react";

interface ImportCardProps {
  icon: LucideIcon;
  title: string;
  description: string;
  cta: string;
  onClick: () => void;
  delayMs: number;
}

function ImportCard({ icon: Icon, title, description, cta, onClick, delayMs }: ImportCardProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      style={{ animationDelay: `${delayMs}ms` }}
      className="group flex flex-col items-start gap-3 rounded-xl border border-blue-100 bg-white p-4 text-left opacity-0 shadow-sm animate-field-group-in transition duration-200 hover:-translate-y-1.5 hover:border-blue-300 hover:shadow-lg motion-reduce:animate-none motion-reduce:opacity-100 motion-reduce:transition-none motion-reduce:hover:translate-y-0 dark:border-gray-700 dark:bg-gray-900"
    >
      <span className="flex h-9 w-9 items-center justify-center rounded-full bg-blue-50 text-brand-600 transition-transform duration-200 group-hover:scale-110 motion-reduce:transition-none motion-reduce:group-hover:scale-100 dark:bg-blue-500/10">
        <Icon className="h-4.5 w-4.5" />
      </span>
      <div>
        <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">{title}</p>
        <p className="mt-1 text-xs leading-5 text-gray-500 dark:text-gray-400">{description}</p>
      </div>
      <span className="mt-1 inline-flex items-center gap-1 text-xs font-semibold text-brand-600">
        {cta}
        <span className="transition-transform duration-200 group-hover:translate-x-1 motion-reduce:transition-none motion-reduce:group-hover:translate-x-0" aria-hidden="true">
          →
        </span>
      </span>
    </button>
  );
}

export function ImportSection({
  onImportSpreadsheet,
  onImportReceipt,
  delayMs = 0,
}: {
  onImportSpreadsheet: () => void;
  onImportReceipt: () => void;
  delayMs?: number;
}) {
  return (
    <div
      style={{ animationDelay: `${delayMs}ms` }}
      className="rounded-xl border border-blue-100 bg-blue-50/50 p-4 opacity-0 animate-field-group-in motion-reduce:animate-none motion-reduce:opacity-100 dark:border-blue-500/10 dark:bg-blue-500/5"
    >
      <div className="flex items-center gap-3 text-xs font-medium uppercase tracking-wide text-gray-400">
        <span className="h-px flex-1 bg-gray-200 dark:bg-gray-700" />
        or
        <span className="h-px flex-1 bg-gray-200 dark:bg-gray-700" />
      </div>
      <p className="mt-3 text-sm font-semibold text-gray-900 dark:text-gray-100">Import instead?</p>
      <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
        Save time by importing products from a file or receipt.
      </p>
      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <ImportCard
          icon={FileSpreadsheet}
          title="Import from Excel/CSV"
          description="Add multiple products at once from a spreadsheet."
          cta="Import products"
          onClick={onImportSpreadsheet}
          delayMs={delayMs + 40}
        />
        <ImportCard
          icon={ScanLine}
          title="Import from receipt"
          description="Extract product details from a photo or scanned document."
          cta="Scan receipt"
          onClick={onImportReceipt}
          delayMs={delayMs + 70}
        />
      </div>
    </div>
  );
}
