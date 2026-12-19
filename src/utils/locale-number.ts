// Constructing Intl.NumberFormat is far costlier than formatting with it.
const formatters = new Map<string, Intl.NumberFormat>();

function getFormatter(locale: string, fractionDigits?: number): Intl.NumberFormat {
  const key = `${locale}:${fractionDigits ?? ''}`;
  let formatter = formatters.get(key);
  if (!formatter) {
    formatter = new Intl.NumberFormat(locale, {
      minimumFractionDigits: fractionDigits,
      maximumFractionDigits: fractionDigits,
    });
    formatters.set(key, formatter);
  }
  return formatter;
}

/**
 * Joins the integer and fraction digits of an exact decimal using the locale's
 * separators. The integer part stays a bigint, so no precision is lost.
 */
export function formatExactDecimal(whole: bigint, fraction: string, locale: string): string {
  const formatter = getFormatter(locale);
  const grouped = formatter.format(whole);
  if (!fraction) return grouped;

  const separator = formatter.formatToParts(1.1).find((part) => part.type === 'decimal')?.value;
  return `${grouped}${separator ?? '.'}${fraction}`;
}

/** Basis points as a percentage, e.g. 500 -> "5.00%" (es: "5,00%"). */
export function formatBpsPercent(basisPoints: number, locale = 'en-US'): string {
  return `${getFormatter(locale, 2).format(basisPoints / 100)}%`;
}
