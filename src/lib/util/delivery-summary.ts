import { convertToLocale } from "./money"

type Estimate = {
  currency_code: string
  /** Net of VAT: the cheapest and dearest postcode zone for one unit. */
  min: number
  max: number
}

/**
 * "Versand nach Österreich: ab 222,00 € (inkl. MwSt., genauer Preis nach
 * Postleitzahl im Checkout)". The backend's estimate is net; where the market
 * charges VAT (`taxRate`, the product's rate) the amount gets it too, so the
 * line reads like the gross price above it. Without VAT the old "plus VAT"
 * wording stays.
 */
export function shippingEstimateText({
  estimate,
  taxRate,
  countryCode,
  countryName,
  t,
}: {
  estimate: Estimate
  taxRate: number | null
  countryCode: string
  countryName: string
  t: (key: string) => string
}): string {
  const gross = (amount: number) =>
    taxRate && taxRate > 0 ? Math.round(amount * (1 + taxRate / 100) * 100) / 100 : amount
  const format = (amount: number) =>
    convertToLocale({ amount: gross(amount), currency_code: estimate.currency_code, countryCode })

  const price =
    estimate.min === estimate.max
      ? format(estimate.min)
      : t("product.shippingFromRange").replace("{price}", format(estimate.min))

  const note =
    taxRate && taxRate > 0
      ? t("product.shippingExactAtCheckoutGross")
      : t("product.shippingExactAtCheckout")

  return `${t("product.shippingFrom")
    .replace("{country}", countryName)
    .replace("{price}", price)} (${note})`
}
