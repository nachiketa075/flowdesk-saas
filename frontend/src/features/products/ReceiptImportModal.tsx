import { useEffect, useRef, useState } from "react";
import { AlertTriangle, CheckCircle2, ImageOff, Loader2, ScanLine, Trash2, UploadCloud } from "lucide-react";

import { Button } from "@/components/ui/Button";
import { EmptyState } from "@/components/ui/EmptyState";
import { Modal } from "@/components/ui/Modal";
import { useToast } from "@/context/ToastContext";
import { getErrorMessage } from "@/utils/errors";
import { useConfirmImport, useReceiptPreview } from "./importHooks";
import type { ImportRow } from "@/types/productImport";

const STAGES = ["Preparing image", "Reading receipt", "Extracting products", "Validating results"];
const ACCEPTED = "image/jpeg,image/png";
const LOW_CONFIDENCE = 80;

function ConfidenceNote({ confidence, field }: { confidence: Record<string, number> | null; field: string }) {
  const value = confidence?.[field];
  if (value === undefined) return null;
  const low = value < LOW_CONFIDENCE;
  return (
    <span className={`ml-2 text-[10px] font-medium ${low ? "text-amber-600" : "text-gray-400"}`}>
      {value}%{low ? " — review" : ""}
    </span>
  );
}

export function ReceiptImportModal({
  isOpen,
  onClose,
  onImported,
}: {
  isOpen: boolean;
  onClose: () => void;
  onImported: () => void;
}) {
  const [stageIndex, setStageIndex] = useState(0);
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [rows, setRows] = useState<ImportRow[] | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [result, setResult] = useState<{ created: number; updated: number; skipped: number; failed: number } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const stageTimer = useRef<number | null>(null);
  const { success, error: toastError } = useToast();
  const preview = useReceiptPreview();
  const confirm = useConfirmImport();

  useEffect(() => {
    if (!isOpen) {
      setImageUrl(null);
      setRows(null);
      setWarnings([]);
      setResult(null);
      setStageIndex(0);
      preview.reset();
      confirm.reset();
      if (stageTimer.current) window.clearInterval(stageTimer.current);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isOpen]);

  function handleFile(file: File) {
    setImageUrl(URL.createObjectURL(file));
    setStageIndex(0);
    stageTimer.current = window.setInterval(() => {
      setStageIndex((index) => Math.min(index + 1, STAGES.length - 1));
    }, 450);
    preview.mutate(file, {
      onSuccess: (data) => {
        if (stageTimer.current) window.clearInterval(stageTimer.current);
        setRows(
          data.rows.map((row, index) => ({
            ...row,
            action: row.row_status === "ready" && row.name && row.selling_price ? "create" : "skip",
            row_number: index + 1,
          })),
        );
        setWarnings(data.warnings);
      },
      onError: (error) => {
        if (stageTimer.current) window.clearInterval(stageTimer.current);
        toastError("Could not read this receipt", getErrorMessage(error));
      },
    });
  }

  function updateRow(rowNumber: number, patch: Partial<ImportRow>) {
    setRows((current) => current?.map((row) => (row.row_number === rowNumber ? { ...row, ...patch } : row)) ?? null);
  }

  function removeRow(rowNumber: number) {
    setRows((current) => current?.filter((row) => row.row_number !== rowNumber) ?? null);
  }

  function handleConfirm() {
    if (!rows) return;
    const missingSku = rows.some((row) => row.action === "create" && !row.sku);
    if (missingSku) {
      toastError("SKU required", "Enter a SKU for every product you're creating, or set it to Skip.");
      return;
    }
    confirm.mutate(rows, {
      onSuccess: (data) => {
        setResult(data);
        if (data.failed === 0) success("Products imported successfully", `${data.created + data.updated} product(s) created.`);
      },
      onError: (error) => toastError("Import failed", getErrorMessage(error)),
    });
  }

  const isProcessing = preview.isPending;
  const readyCount = rows?.filter((r) => r.action !== "skip").length ?? 0;

  return (
    <Modal isOpen={isOpen} onClose={onClose} title="Import from receipt" maxWidth="max-w-4xl">
      {!rows && !isProcessing && (
        <div className="flex flex-col items-center gap-3 rounded-xl border-2 border-dashed border-gray-300 bg-gray-50 px-6 py-12 text-center dark:border-gray-700 dark:bg-gray-800/40">
          <UploadCloud className="h-8 w-8 text-brand-600" />
          <div>
            <p className="text-sm font-medium text-gray-900 dark:text-gray-100">Choose a photo of a receipt or note</p>
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              Supports .jpg, .jpeg and .png, up to 8MB. Works best on clear, well-lit photos — handwriting recognition
              is best-effort, so review every field before confirming.
            </p>
          </div>
          <div className="flex gap-3">
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="button" onClick={() => fileInputRef.current?.click()}>
              <ScanLine className="h-4 w-4" />
              Choose image
            </Button>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            aria-label="Choose receipt image"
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

      {rows && !result && (
        <div className="flex flex-col gap-4">
          {warnings.length > 0 && (
            <p className="rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700 dark:bg-amber-500/10 dark:text-amber-400">
              {warnings[0]}
            </p>
          )}
          <div className="grid gap-4 lg:grid-cols-[minmax(0,220px)_1fr]">
            <div className="overflow-hidden rounded-lg border border-gray-200 dark:border-gray-800">
              {imageUrl ? (
                <img src={imageUrl} alt="Uploaded receipt" className="max-h-72 w-full object-contain bg-gray-50 dark:bg-gray-800" />
              ) : (
                <div className="flex h-40 items-center justify-center text-gray-300">
                  <ImageOff className="h-6 w-6" />
                </div>
              )}
            </div>

            <div className="flex flex-col gap-3">
              {rows.length === 0 && (
                <EmptyState icon={ScanLine} title="No products detected" description="Try a clearer photo, or add this product manually instead." />
              )}
              {rows.map((row) => (
                <div key={row.row_number} className="rounded-lg border border-gray-200 p-3 dark:border-gray-800">
                  <div className="mb-2 flex items-center justify-between">
                    <span className="text-xs font-semibold uppercase tracking-wide text-gray-400">Product {row.row_number}</span>
                    <div className="flex items-center gap-2">
                      <select
                        value={row.action}
                        onChange={(e) => updateRow(row.row_number, { action: e.target.value as ImportRow["action"] })}
                        className="rounded border border-gray-200 bg-white px-1 py-0.5 text-xs dark:border-gray-700 dark:bg-gray-900"
                      >
                        <option value="create">Create</option>
                        <option value="skip">Skip</option>
                      </select>
                      <button type="button" onClick={() => removeRow(row.row_number)} aria-label="Remove product" className="text-gray-400 hover:text-red-500">
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <label className="col-span-2 flex flex-col gap-1">
                      <span className="text-gray-500">
                        Product name
                        <ConfidenceNote confidence={row.confidence} field="name" />
                      </span>
                      <input
                        value={row.name ?? ""}
                        onChange={(e) => updateRow(row.row_number, { name: e.target.value })}
                        className="h-8 rounded border border-gray-200 bg-white px-2 dark:border-gray-700 dark:bg-gray-900"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-gray-500">
                        Quantity
                        <ConfidenceNote confidence={row.confidence} field="current_stock" />
                      </span>
                      <input
                        value={row.current_stock ?? ""}
                        onChange={(e) => updateRow(row.row_number, { current_stock: Number(e.target.value) || 0 })}
                        className="h-8 rounded border border-gray-200 bg-white px-2 dark:border-gray-700 dark:bg-gray-900"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-gray-500">
                        Selling price
                        <ConfidenceNote confidence={row.confidence} field="selling_price" />
                      </span>
                      <input
                        value={row.selling_price ?? ""}
                        onChange={(e) => updateRow(row.row_number, { selling_price: e.target.value })}
                        className="h-8 rounded border border-gray-200 bg-white px-2 dark:border-gray-700 dark:bg-gray-900"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-gray-500">SKU (required)</span>
                      <input
                        value={row.sku ?? ""}
                        placeholder="Enter a SKU"
                        onChange={(e) => updateRow(row.row_number, { sku: e.target.value })}
                        className="h-8 rounded border border-gray-200 bg-white px-2 dark:border-gray-700 dark:bg-gray-900"
                      />
                    </label>
                    <label className="flex flex-col gap-1">
                      <span className="text-gray-500">Cost price</span>
                      <input
                        value={row.cost_price ?? ""}
                        onChange={(e) => updateRow(row.row_number, { cost_price: e.target.value })}
                        className="h-8 rounded border border-gray-200 bg-white px-2 dark:border-gray-700 dark:bg-gray-900"
                      />
                    </label>
                  </div>
                  {row.errors.length > 0 && (
                    <p className="mt-2 text-[11px] text-amber-600">{row.errors.join(" · ")}</p>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="sticky bottom-0 -mx-6 flex items-center justify-between gap-3 border-t border-gray-100 bg-white px-6 pt-4 dark:border-gray-800 dark:bg-gray-900">
            <p className="text-xs text-gray-500 dark:text-gray-400">{readyCount} product(s) will be created.</p>
            <div className="flex gap-3">
              <Button type="button" variant="outline" onClick={onClose}>
                Cancel
              </Button>
              <Button type="button" isLoading={confirm.isPending} disabled={readyCount === 0} onClick={handleConfirm}>
                Create {readyCount} products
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

      {!rows && !isProcessing && preview.isError && (
        <div className="mt-4">
          <EmptyState icon={ScanLine} title="Could not read this receipt" description={getErrorMessage(preview.error)} />
        </div>
      )}
    </Modal>
  );
}
