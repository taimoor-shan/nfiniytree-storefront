/**
 * The line beside a price that says what it includes: "inkl. 20 % MwSt.",
 * "incl. 20% VAT". `rate` is the price's `tax_rate` (`getPricesForVariant()`);
 * without one (a market that charges no VAT, or prices fetched without a
 * country) the old `product.netPrice` text is shown, as before.
 *
 * `t` is the page's translator; the rate is written with the language's
 * decimal comma (5,5 in German).
 */
export function vatLabel(
  t: (key: string) => string,
  rate: number | null | undefined,
  locale?: string | null
): string {
  if (rate == null || !(rate > 0)) {
    return t("product.netPrice")
  }

  const formatted = new Intl.NumberFormat(numberLocale(locale), {
    maximumFractionDigits: 1,
  }).format(rate)

  return t("product.vatIncluded").replace("{rate}", formatted)
}

function numberLocale(locale?: string | null): string {
  const lang = (locale || "en").toLowerCase()
  if (lang.startsWith("de")) return "de-DE"
  if (lang.startsWith("hu")) return "hu-HU"
  return "en-GB"
}
