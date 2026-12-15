import { convertCurrencyMinor, formatMoney, PACKAGE_CURRENCIES } from "../lib/format";

export function CurrencyPrices({
  amountMinor,
  currency,
  className = "grid gap-1",
}: {
  amountMinor: number;
  currency: string;
  className?: string;
}) {
  return (
    <div className={className} aria-label={`Approximate price equivalents from ${currency}`}>
      {PACKAGE_CURRENCIES.map((displayCurrency) => (
        <span key={displayCurrency} className="whitespace-nowrap">
          {formatMoney(
            convertCurrencyMinor(amountMinor, currency, displayCurrency),
            displayCurrency,
          )}
          <span className="ml-1 text-[0.8em] font-normal text-muted-foreground">
            {displayCurrency}
            {displayCurrency === currency ? " · base" : " · approx."}
          </span>
        </span>
      ))}
    </div>
  );
}
