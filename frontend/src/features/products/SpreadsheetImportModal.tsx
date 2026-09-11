import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, FileSpreadsheet, Loader2, UploadCloud } from "lucide-react";

import { Badge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/utils/errors";
import { useConfirmImport, useSpreadsheetPreview } from "./importHooks";
import type { ImportRow, ImportRowAction, SpreadsheetPreview } from "@/types/productImport";

const STAGES = ["Reading file", "Mapping columns", "Validating rows"];
const ACCEPTED = ".csv,.xlsx";

function StatusBadge({ row }: { row: ImportRow }) {
  if (row.row_status === "needs_attention") return <Badge variant="red">Needs attention</Badge>;
  if (row.row_status === "duplicate") return <Badge variant="amber">Existing SKU</Badge>;
  return <Badge variant="green">Ready</Badge>;
}

function actionOptions(row: ImportRow): { value: ImportRowAction; label: string }[] {
  if (row.is_duplicate) {
    return [
      { value: "update", label: "Update existing" },
      { value: "skip", label: "Skip" },
    ];
  }
  return [
    { value: "create", label: "Create" },
    { value: "skip", label: "Skip" },
  ];
}

export function SpreadsheetImportModal({
  isOpen,
  onClose,
  onImported,
}: {
  isOpen: boolean;
  onClose: () => void;
  onImported: () => void;
}) {
  const [stageIndex, setStageIndex] = useState(0);
  const [preview, setPreview] = useState<SpreadsheetPreview | null>(null);
  const [rows, setRows] = useState<ImportRow[]>([]);
  const [result, setResult] = useState<{ created: number; updated: number; skipped: number; failed: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stageTimer = useRef<number | null>(null);
  const { success, error: toastError } = useToast();
  const preview_ = useSpreadsheetPreview();
  const confirm = useConfirmImport();

  useEffect(() => {
    if (!isOpen) {
      setPreview(null);
      setRows([]);
      setResult(null);
      setStageIndex(0);
      preview_.reset();
      confirm.reset();
      if (stageTimer.current) window.clearInterval(stageTimer.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  function handleFile(file: File) {
    setStageIndex(0);
    stageTimer.current = window.setInterval(() => {
      setStageIndex((index) => Math.min(index + 1, STAGES.length - 1));
    }, 500);
    preview_.mutate(file, {
      onSuccess: (data) => {
        if (stageTimer.current) window.clearInterval(stageTimer.current);
        setPreview(data);
        setRows(data.rows);
      },
      onError: (error) => {
        if (stageTimer.current) window.clearInterval(stageTimer.current);
        toastError("Could not read this file", getErrorMessage(error));
      },
    });
  }

  function updateRow(rowNumber: number, patch: Partial<ImportRow>) {
    setRows((current) => current.map((row) => (row.row_number === rowNumber ? { ...row, ...patch } : row)));
  }

  function handleConfirm() {
    const submittable = rows.filter((row) => row.action !== "skip");
    confirm.mutate(rows, {
      onSuccess: (data) => {
        setResult(data);
        if (data.failed === 0) {
          success("Products imported successfully", `${data.created + data.updated} of ${rows.length} rows applied.`);
        }
      },
      onError: (error) => toastError("Import failed", getErrorMessage(error)),
    });
    if (submittable.length === 0) {
      toastError("Nothing to import", "Every row is set to skip.");
    }
  }

  const isProcessing = preview_.isPending;
  const readyCount = rows.filter((r) => r.action !== "skip").length;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Import from Excel/CSV" maxWidth="max-w-3xl">
      {!preview && !isProcessing && (
        <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 px-6 py-12 text-center dark:border-gray-700 dark:bg-gray-800/40">
          <UploadCloud className="h-8 w-8 text-brand-600" />
          <div>
            <p className="text-sm font-medium text-gray-900 dark:text-gray-100">Choose a spreadsheet to import</p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">Supports .xlsx and .csv files up to 5MB.</p>
          </div>
          <div className="flex gap-3">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" onClick={() => fileInputRef.current?.click()}>
              <FileSpreadsheet className="h-4 w-4" />
              Choose file
            </Button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            aria-label="Choose spreadsheet file"
            accept={ACCEPTED}
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) handleFile(file);
              event.target.value = "";
            }}
          />
        </div>
      )}

      {isProcessing && (
        <div className="flex flex-col items-center gap-4 py-16">
          <Loader2 className="h-6 w-6 animate-spin text-brand-600" />
          <p className="text-sm font-medium text-gray-700 transition-opacity duration-300 dark:text-gray-300" key={stageIndex}>
            {STAGES[stageIndex]}…
          </p>
        </div>
      )}

      {preview && !result && (
        <div className="flex flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2 text-sm">
            <span className="font-medium text-gray-900 dark:text-gray-100">
              {preview.summary.total_rows} rows detected
            </span>
            <Badge variant="green">{preview.summary.ready} ready</Badge>
            {preview.summary.duplicates > 0 && <Badge variant="amber">{preview.summary.duplicates} existing SKU</Badge>}
            {preview.summary.needs_attention > 0 && (
              <Badge variant="red">{preview.summary.needs_attention} need attention</Badge>
            )}
          </div>

          <div className="rounded-lg border border-gray-200 p-3 text-xs dark:border-gray-800">
            <p className="mb-2 font-semibold uppercase tracking-wide text-gray-400">Column mapping</p>
            <div className="flex flex-wrap gap-x-4 gap-y-1">
              {preview.mapping.map((m) => (
                <span key={m.source_column} className="text-gray-600 dark:text-gray-300">
                  {m.source_column} <span aria-hidden="true">→</span>{" "}
                  {m.mapped_field ? <span className="font-medium">{m.mapped_field.replaceAll("_", " ")}</span> : "Ignore"}
                </span>
              ))}
            </div>
          </div>

          <div className="max-h-80 overflow-auto rounded-lg border border-gray-200 dark:border-gray-800">
            <table className="w-full text-left text-xs">
              <thead className="sticky top-0 border-b border-gray-100 bg-white text-gray-500 dark:border-gray-800 dark:bg-gray-900">
                <tr>
                  {["#", "SKU", "Name", "Cost", "Price", "Stock", "Min", "Status", "Action"].map((h) => (
                    <th key={h} className="whitespace-nowrap px-3 py-2 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100 dark:divide-gray-800">
                {rows.map((row) => (
                  <tr key={row.row_number} className={row.row_status === "needs_attention" ? "bg-red-50/50 dark:bg-red-500/5" : undefined}>
                    <td className="px-3 py-1.5 text-gray-400">{row.row_number}</td>
                    <td className="px-3 py-1.5">
                      <input
                        value={row.sku ?? ""}
                        onChange={(e) => updateRow(row.row_number, { sku: e.target.value })}
                        className="w-24 rounded border border-transparent bg-transparent px-1 py-0.5 hover:border-gray-200 focus:border-brand-500 focus:outline-none dark:hover:border-gray-700"
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        value={row.name ?? ""}
                        onChange={(e) => updateRow(row.row_number, { name: e.target.value })}
                        className="w-32 rounded border border-transparent bg-transparent px-1 py-0.5 hover:border-gray-200 focus:border-brand-500 focus:outline-none dark:hover:border-gray-700"
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        value={row.cost_price ?? ""}
                        onChange={(e) => updateRow(row.row_number, { cost_price: e.target.value })}
                        className="w-16 rounded border border-transparent bg-transparent px-1 py-0.5 hover:border-gray-200 focus:border-brand-500 focus:outline-none dark:hover:border-gray-700"
                      />
                    </td>
                    <td className="px-3 py-1.5">
                      <input
                        value={row.selling_price ?? ""}
                        onChange={(e) => updateRow(row.row_number, { selling_price: e.target.value })}
                        className="w-16 rounded border border-transparent bg-transparent px-1 py-0.5 hover:border-gray-200 focus:border-brand-500 focus:outline-none dark:hover:border-gray-700"
                      />
                    </td>
                    <td className="px-3 py-1.5">{row.current_stock ?? 0}</td>
                    <td className="px-3 py-1.5">{row.minimum_stock ?? 0}</td>
                    <td className="px-3 py-1.5">
                      <StatusBadge row={row} />
                      {row.errors.length > 0 && (
                        <p className="mt-0.5 max-w-[10rem] text-[10px] text-red-500">{row.errors[0]}</p>
                      )}
                    </td>
                    <td className="px-3 py-1.5">
                      <select
                        value={row.action}
                        onChange={(e) => updateRow(row.row_number, { action: e.target.value as ImportRowAction })}
                        className="rounded border border-gray-200 bg-white px-1 py-0.5 text-xs dark:border-gray-700 dark:bg-gray-900"
                      >
                        {actionOptions(row).map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                          </option>
                        ))}
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="sticky bottom-0 -mx-6 flex items-center justify-between gap-3 border-t border-gray-100 bg-white px-6 pt-4 dark:border-gray-800 dark:bg-gray-900">
            <p className="text-xs text-gray-500 dark:text-gray-400">{readyCount} of {rows.length} rows will be imported.</p>
            <div className="flex gap-3">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="button" isLoading={confirm.isPending} disabled={readyCount === 0} onClick={handleConfirm}>
                Import {readyCount} products
              </Button>
            </div>
          </div>
        </div>
      )}

      {result && (
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          {result.failed === 0 ? (
            <CheckCircle2 className="h-10 w-10 animate-field-group-in text-emerald-500 motion-reduce:animate-none" />
          ) : (
            <AlertTriangle className="h-10 w-10 text-amber-500" />
          )}
          <p className="text-sm font-semibold text-gray-900 dark:text-gray-100">
            {result.failed === 0 ? "Products imported successfully" : "Import finished with some issues"}
          </p>
          <p className="text-xs text-gray-500 dark:text-gray-400">
            {result.created} created · {result.updated} updated · {result.skipped} skipped
            {result.failed > 0 ? ` · ${result.failed} failed` : ""}
          </p>
          <Button type="button" onClick={onImported} className="mt-2">
            Done
          </Button>
        </div>
      )}

      {!preview && !isProcessing && preview_.isError && (
        <div className="mt-4">
          <EmptyState icon={FileSpreadsheet} title="Could not read this file" description={getErrorMessage(preview_.error)} />
        </div>
      )}
    </Modal>
  );
}
