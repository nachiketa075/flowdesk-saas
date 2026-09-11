// Digit grouping differs by locale even when the currency code is the same
// (e.g. INR is grouped in lakhs/crores under en-IN: ₹1,25,000, not ₹125,000).
// This maps a currency code to the locale whose grouping convention matches
// how that currency is actually written, instead of relying on the runtime's
// default locale.
const CURRENCY_LOCALES: Record<string, string> = {
  INR: "en-IN",
};

export function formatMoney(value: string | number, currency: string, options?: Intl.NumberFormatOptions): string {
  const locale = CURRENCY_LOCALES[currency];
  return new Intl.NumberFormat(locale, { style: "currency", currency, ...options }).format(Number(value ?? 0));
}
