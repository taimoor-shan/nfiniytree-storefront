import { convertToLocale } from "./money"

type Estimate = {
  currency_code: string
  /** Net of VAT: the cheapest and dearest postcode zone for one unit. */
  min: number
  max: number
}

/**
 * "Versand nach Österreich: ab 222,00 € (zzgl. MwSt., genauer Preis nach
 * Postleitzahl im Checkout)". The shop sells B2B net in every market (client
 * decision, 2026-12-19), so the amount is the backend's net estimate, like the
 * net price above it.
 */
export function shippingEstimateText({
  estimate,
  countryCode,
  countryName,
  t,
}: {
  estimate: Estimate
  countryCode: string
  countryName: string
  t: (key: string) => string
}): string {
  const format = (amount: number) =>
    convertToLocale({ amount, currency_code: estimate.currency_code, countryCode })

  const price =
    estimate.min === estimate.max
      ? format(estimate.min)
      : t("product.shippingFromRange").replace("{price}", format(estimate.min))

  const note = t("product.shippingExactAtCheckout")

  return `${t("product.shippingFrom")
    .replace("{country}", countryName)
    .replace("{price}", price)} (${note})`
}
