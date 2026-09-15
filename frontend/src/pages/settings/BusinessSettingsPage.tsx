import { useEffect } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { motion, useReducedMotion } from "framer-motion";
import { Settings } from "lucide-react";
import { Controller, useForm } from "react-hook-form";

import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/Card";
import { EmptyState } from "@/components/ui/EmptyState";
import { Input } from "@/components/ui/Input";
import { Skeleton } from "@/components/ui/Skeleton";
import { staggerContainer, staggerItem } from "@/components/motion/variants";
import { useAuth } from "@/context/AuthContext";
import { useToast } from "@/context/ToastContext";
import { useBusinessSettings, useUpdateBusinessSettings } from "@/features/settings/hooks";
import { businessSettingsSchema, type BusinessSettingsFormValues, type ValidBusinessSettingsFormValues } from "@/features/settings/schemas";
import type { BusinessSettings, BusinessSettingsUpdate } from "@/types/settings";
import { getErrorMessage } from "@/utils/errors";

const TEXT_FIELDS = ["legal_name", "email", "phone", "address", "city", "state", "country", "tax_id"] as const;
const EMPTY_VALUES: BusinessSettingsFormValues = {
  name: "", legal_name: "", email: "", phone: "", address: "", city: "", state: "", country: "",
  tax_id: "", currency: "USD", default_tax_rate: 0, allow_backorder: false, low_stock_notifications_enabled: false,
};

function formValues(settings: BusinessSettings): BusinessSettingsFormValues {
  return {
    name: settings.name, legal_name: settings.legal_name ?? "", email: settings.email ?? "", phone: settings.phone ?? "",
    address: settings.address ?? "", city: settings.city ?? "", state: settings.state ?? "", country: settings.country ?? "",
    tax_id: settings.tax_id ?? "", currency: settings.currency, default_tax_rate: settings.default_tax_rate,
    allow_backorder: settings.allow_backorder, low_stock_notifications_enabled: settings.low_stock_notifications_enabled,
  };
}

function changedPayload(values: ValidBusinessSettingsFormValues, original: BusinessSettingsFormValues): BusinessSettingsUpdate {
  const payload: BusinessSettingsUpdate = {};
  for (const field of TEXT_FIELDS) if (values[field] !== original[field]) payload[field] = values[field] || null;
  if (values.name !== original.name) payload.name = values.name;
  if (values.currency !== original.currency) payload.currency = values.currency;
  if (values.default_tax_rate !== original.default_tax_rate) payload.default_tax_rate = values.default_tax_rate;
  if (values.allow_backorder !== original.allow_backorder) payload.allow_backorder = values.allow_backorder;
  if (values.low_stock_notifications_enabled !== original.low_stock_notifications_enabled) payload.low_stock_notifications_enabled = values.low_stock_notifications_enabled;
  return payload;
}

function Toggle({ checked, onChange, disabled, label, description }: { checked: boolean; onChange: (checked: boolean) => void; disabled: boolean; label: string; description: string }) {
  return <label className="flex cursor-pointer items-start justify-between gap-4 rounded-xl border border-gray-200 p-4 focus-within:ring-2 focus-within:ring-brand-500/40 dark:border-gray-700">
    <span><span className="block text-sm font-medium text-gray-900 dark:text-gray-100">{label}</span><span className="mt-1 block text-sm text-gray-500 dark:text-gray-400">{description}</span></span>
    <input type="checkbox" className="peer sr-only" checked={checked} onChange={(event) => onChange(event.target.checked)} disabled={disabled} aria-label={label} />
    <span aria-hidden="true" className="relative mt-0.5 h-6 w-11 shrink-0 rounded-full bg-gray-300 transition-colors after:absolute after:left-1 after:top-1 after:h-4 after:w-4 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:bg-brand-600 peer-checked:after:translate-x-5 peer-disabled:opacity-50 dark:bg-gray-700" />
  </label>;
}

export function BusinessSettingsPage() {
  const settings = useBusinessSettings();
  const updater = useUpdateBusinessSettings();
  const { hasPermission } = useAuth();
  const toast = useToast();
  const reduceMotion = useReducedMotion();
  const canUpdate = hasPermission("settings:update");
  const { register, control, handleSubmit, reset, formState: { errors, isDirty } } = useForm<BusinessSettingsFormValues>({ resolver: zodResolver(businessSettingsSchema), defaultValues: EMPTY_VALUES });

  useEffect(() => { if (settings.data) reset(formValues(settings.data)); }, [settings.data, reset]);
  if (settings.isLoading) return <div aria-label="Loading business settings" className="space-y-4"><Skeleton className="h-16" />{Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-40" />)}</div>;
  if (settings.isError || !settings.data) return <Card><EmptyState icon={Settings} title="Could not load business settings" description="Check your connection and try again." action={<Button variant="outline" onClick={() => settings.refetch()}>Retry</Button>} /></Card>;

  const disabled = !canUpdate || updater.isPending;
  const submit = async (values: BusinessSettingsFormValues) => {
    const parsed = businessSettingsSchema.parse(values);
    try {
      const updated = await updater.mutateAsync(changedPayload(parsed, formValues(settings.data!)));
      reset(formValues(updated));
      toast.success("Business settings saved");
    } catch (error) { toast.error("Could not save business settings", getErrorMessage(error)); }
  };
  const sectionProps = { variants: reduceMotion ? undefined : staggerItem };

  return <motion.div className="mx-auto max-w-5xl space-y-5" initial={reduceMotion ? false : "hidden"} animate="visible" variants={reduceMotion ? undefined : staggerContainer}>
    <motion.div {...sectionProps}><h1 className="text-xl font-semibold text-gray-900 dark:text-gray-100">Business Settings</h1><p className="mt-1 text-sm text-gray-500 dark:text-gray-400">Manage your business information and operational preferences.</p></motion.div>
    {!canUpdate && <p role="status" className="rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800 dark:border-amber-900 dark:bg-amber-950/40 dark:text-amber-200">You have read-only access to these settings.</p>}
    <form onSubmit={handleSubmit(submit)} className="space-y-5" noValidate>
      <motion.div {...sectionProps}><Card><CardHeader><CardTitle>Business Information</CardTitle></CardHeader><CardContent className="grid gap-4 md:grid-cols-2"><Input label="Business name" disabled={disabled} error={errors.name?.message} autoComplete="organization" {...register("name")} /><Input label="Legal name" disabled={disabled} error={errors.legal_name?.message} {...register("legal_name")} /><Input label="Email" type="email" disabled={disabled} error={errors.email?.message} autoComplete="email" {...register("email")} /><Input label="Phone" type="tel" disabled={disabled} error={errors.phone?.message} autoComplete="tel" {...register("phone")} /></CardContent></Card></motion.div>
      <motion.div {...sectionProps}><Card><CardHeader><CardTitle>Address</CardTitle></CardHeader><CardContent className="grid gap-4 md:grid-cols-2"><Input label="Address" disabled={disabled} error={errors.address?.message} autoComplete="street-address" {...register("address")} /><Input label="City" disabled={disabled} error={errors.city?.message} autoComplete="address-level2" {...register("city")} /><Input label="State" disabled={disabled} error={errors.state?.message} autoComplete="address-level1" {...register("state")} /><Input label="Country" disabled={disabled} error={errors.country?.message} autoComplete="country-name" {...register("country")} /></CardContent></Card></motion.div>
      <motion.div {...sectionProps}><Card><CardHeader><CardTitle>Tax &amp; Currency</CardTitle></CardHeader><CardContent className="grid gap-4 md:grid-cols-2"><Input label="Tax ID" disabled={disabled} error={errors.tax_id?.message} {...register("tax_id")} /><Input label="Currency" disabled={disabled} error={errors.currency?.message} maxLength={3} className="uppercase" hint="3-letter ISO currency code" {...register("currency")} /><Input label="Default tax rate" type="number" min="0" step="0.01" disabled={disabled} error={errors.default_tax_rate?.message} hint="Percentage applied by default" {...register("default_tax_rate", { valueAsNumber: true })} /></CardContent></Card></motion.div>
      <motion.div {...sectionProps}><Card><CardHeader><CardTitle>Inventory Preferences</CardTitle></CardHeader><CardContent><Controller name="allow_backorder" control={control} render={({ field }) => <Toggle checked={field.value} onChange={field.onChange} disabled={disabled} label="Allow backorders" description="Allow orders even when available stock is insufficient." />} /></CardContent></Card></motion.div>
      <motion.div {...sectionProps}><Card><CardHeader><CardTitle>Notification Preferences</CardTitle></CardHeader><CardContent><Controller name="low_stock_notifications_enabled" control={control} render={({ field }) => <Toggle checked={field.value} onChange={field.onChange} disabled={disabled} label="Low-stock notifications" description="Receive notifications when inventory falls below the configured minimum." />} /></CardContent></Card></motion.div>
      {canUpdate && <motion.div {...sectionProps} className="flex justify-end"><Button type="submit" isLoading={updater.isPending} disabled={!isDirty || updater.isPending}>Save changes</Button></motion.div>}
    </form>
  </motion.div>;
}
