export const PACKAGE_CURRENCIES = ["INR", "USD", "SAR"] as const;
export type PackageCurrency = (typeof PACKAGE_CURRENCIES)[number];

export const INR_PER_USD = 92.01;
export const SAR_PER_USD = 3.75;

function requirePackageCurrency(currency: string): PackageCurrency {
  switch (currency) {
    case "INR":
    case "USD":
    case "SAR":
      return currency;
    default:
      throw new RangeError(`Unsupported package currency: ${currency}`);
  }
}

export function convertCurrencyMinor(minor: number, fromCurrency: string, toCurrency: string) {
  const from = requirePackageCurrency(fromCurrency);
  const to = requirePackageCurrency(toCurrency);
  const usdMinor =
    from === "USD" ? minor : from === "INR" ? minor / INR_PER_USD : minor / SAR_PER_USD;
  const converted =
    to === "USD" ? usdMinor : to === "INR" ? usdMinor * INR_PER_USD : usdMinor * SAR_PER_USD;
  return Math.round(converted);
}

export function formatMoney(minor: number, currency = "INR") {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency,
    maximumFractionDigits: minor % 100 === 0 ? 0 : 2,
  }).format(minor / 100);
}

export function formatDate(value: string | Date | null | undefined, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short", year: "numeric" }) {
  if (!value) return "—";
  const date = typeof value === "string" ? new Date(value.length === 10 ? `${value}T00:00:00Z` : value) : value;
  return new Intl.DateTimeFormat("en-GB", { ...opts, timeZone: "UTC" }).format(date);
}

export function formatDateTime(value: string | Date | null | undefined) {
  if (!value) return "—";
  return new Intl.DateTimeFormat("en-GB", { dateStyle: "medium", timeStyle: "short" }).format(
    typeof value === "string" ? new Date(value) : value,
  );
}

export const initials = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
