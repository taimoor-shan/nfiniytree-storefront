import { HttpTypes } from "@medusajs/types"
import { getPercentageDiff } from "./get-percentage-diff"
import { convertToLocale } from "./money"

/**
 * The VAT a variant's price carries in this market, in percent (20, 19, 27),
 * read from Medusa's own figures: `calculated_amount_with_tax` and
 * `calculated_amount_without_tax` are there only when the products were asked
 * for with a `country_code` (`listProducts()` sends it). Null when they are
 * missing or the market charges no VAT (both amounts equal): the page then
 * shows the price as Medusa stores it, with no VAT line.
 */
export const getTaxRate = (calculated: any): number | null => {
  const withTax = calculated?.calculated_amount_with_tax
  const withoutTax = calculated?.calculated_amount_without_tax

  if (
    typeof withTax !== "number" ||
    typeof withoutTax !== "number" ||
    withoutTax <= 0 ||
    withTax <= withoutTax
  ) {
    return null
  }

  // One decimal is enough for any EU rate (5.5 %, 7.7 %); rounding hides the
  // cent rounding of the two amounts.
  return Math.round(((withTax - withoutTax) / withoutTax) * 1000) / 10
}

/**
 * The price a shopper pays for one unit, VAT included where the market charges
 * VAT (gross prices are what consumers in the EU must be shown), and the rate.
 * `tax_rate` is null when the market charges none, and the amounts are then
 * Medusa's stored ones.
 */
export const getPricesForVariant = (variant: any, countryCode?: string) => {
  const calculated = variant?.calculated_price

  if (!calculated?.calculated_amount) {
    return null
  }

  const currencyCode = calculated.currency_code
  const taxRate = getTaxRate(calculated)
  const taxInclusive = !!calculated.is_calculated_price_tax_inclusive
  // Prices stored without VAT get it added; prices stored with VAT already
  // carry it. Either way `calculated_amount_with_tax` is the gross amount.
  const gross = (net: number) =>
    taxRate == null || taxInclusive
      ? net
      : Math.round(net * (1 + taxRate / 100) * 100) / 100

  const calculatedAmount =
    taxRate != null && typeof calculated.calculated_amount_with_tax === "number"
      ? calculated.calculated_amount_with_tax
      : calculated.calculated_amount
  let originalAmount =
    taxRate != null && typeof calculated.original_amount_with_tax === "number"
      ? calculated.original_amount_with_tax
      : calculated.original_amount

  // For override price lists, original_amount equals calculated_amount.
  // We need to find the base (non-price-list) price from the variant's prices array.
  const isOverride =
    calculated.is_calculated_price_price_list &&
    calculated.original_amount === calculated.calculated_amount

  if (isOverride && variant.prices?.length) {
    const basePrice = variant.prices.find(
      (p: any) =>
        !p.price_list_id &&
        p.currency_code === currencyCode
    )
    if (basePrice) {
      originalAmount = gross(basePrice.amount)
    }
  }

  return {
    calculated_price_number: calculatedAmount,
    calculated_price: convertToLocale({
      amount: calculatedAmount,
      currency_code: currencyCode,
      countryCode,
    }),
    original_price_number: originalAmount,
    original_price: convertToLocale({
      amount: originalAmount,
      currency_code: currencyCode,
      countryCode,
    }),
    currency_code: currencyCode,
    price_type: calculated.calculated_price?.price_list_type,
    percentage_diff: getPercentageDiff(
      originalAmount,
      calculatedAmount
    ),
    tax_rate: taxRate,
  }
}

export function getProductPrice({
  product,
  variantId,
  countryCode,
}: {
  product: HttpTypes.StoreProduct
  variantId?: string
  countryCode?: string
}) {
  if (!product || !product.id) {
    throw new Error("No product provided")
  }

  const cheapestPrice = () => {
    if (!product || !product.variants?.length) {
      return null
    }

    // A variant whose price is 0 has no price to show (`getPricesForVariant`),
    // so it must not stand in for the cheapest one and hide the priced ones.
    // Compared on the amount shown (gross where VAT applies), not the stored
    // one, in case variants' prices differ in whether they include VAT.
    return (
      product.variants
        .map((v: any) => getPricesForVariant(v, countryCode))
        .filter((p): p is NonNullable<typeof p> => !!p)
        .sort((a, b) => a.calculated_price_number - b.calculated_price_number)[0] ?? null
    )
  }

  const variantPrice = () => {
    if (!product || !variantId) {
      return null
    }

    const variant: any = product.variants?.find(
      (v) => v.id === variantId || v.sku === variantId
    )

    if (!variant) {
      return null
    }

    return getPricesForVariant(variant, countryCode)
  }

  return {
    product,
    cheapestPrice: cheapestPrice(),
    variantPrice: variantPrice(),
  }
}

/**
 * True when no variant of the product has a price in this market: the piece's
 * price is not settled. The storefront then says "Price on request" instead of
 * a price, never a zero or a placeholder, and the product cannot be bought.
 */
export function isPriceOnRequest(product: HttpTypes.StoreProduct): boolean {
  return !getProductPrice({ product }).cheapestPrice
}

/**
 * True when the price depends on which variant is chosen: two or more variants
 * have a price and the prices are not all the same. Only then does the product
 * page open on "From <lowest price>" and wait for the visitor to pick a
 * variant. A product whose variants all cost the same, or that has a single
 * variant, has one price to show and nothing to choose first.
 *
 * Variants without a price (none, or zero) are left out, as in the cheapest
 * price above, so one of them never turns a single price into a range.
 */
export function hasPriceRange(product: HttpTypes.StoreProduct): boolean {
  const amounts = new Set<number>()

  for (const variant of product?.variants ?? []) {
    const amount = variant.calculated_price?.calculated_amount
    if (amount) {
      amounts.add(amount)
    }
  }

  return amounts.size > 1
}
