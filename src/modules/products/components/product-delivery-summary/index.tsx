import { HttpTypes } from "@medusajs/types"
import { CalendarClock, Truck } from "lucide-react"
import { getDeliveryEstimate } from "@lib/data/delivery-estimate"
import { getLocale } from "@lib/data/locale-actions"
import { translate } from "@lib/i18n"
import { getCountryName } from "@lib/util/country-name"
import { shippingEstimateText } from "@lib/util/delivery-summary"
import { getProductPrice } from "@lib/util/get-product-price"
import LocalizedClientLink from "@modules/common/components/localized-client-link"

const ENGLISH_COUNTRY: Record<string, string> = {
  at: "Austria",
  de: "Germany",
  hu: "Hungary",
}

/**
 * Right under the price: that the piece is made to order, how long delivery
 * to the market's country takes, and what delivery costs there before the
 * postcode is known (the backend's Shipping rates, `GET /store/delivery-estimate`).
 *
 * The delivery time is a dictionary text per country
 * (`product.deliveryTime.<country>`), so it is changed without code; a country
 * with none leaves that part out. The delivery cost carries VAT at the
 * product's rate when the market charges VAT, so it reads like the price above.
 */
export default async function ProductDeliverySummary({
  product,
  region,
  countryCode,
}: {
  product: HttpTypes.StoreProduct
  region: HttpTypes.StoreRegion
  countryCode: string
}) {
  const locale = (await getLocale()) || "en"
  const country = countryCode.toLowerCase()
  const t = (key: string) => translate(key, locale)
  const taxRate = getProductPrice({ product, countryCode }).cheapestPrice?.tax_rate ?? null

  const keys = [
    "product.madeToOrder",
    "product.deliveryTime",
    `product.deliveryTime.${country}`,
    "product.shippingFrom",
    "product.shippingFromRange",
    "product.shippingExactAtCheckout",
    "product.shippingExactAtCheckoutGross",
    "product.shippingPolicyLink",
  ]
  const [estimate, texts] = await Promise.all([
    getDeliveryEstimate({
      productId: product.id!,
      countryCode: country,
      currencyCode: region.currency_code,
    }),
    Promise.all(keys.map(async (k) => [k, await t(k)] as const)).then(
      (entries) => Object.fromEntries(entries) as Record<string, string>
    ),
  ])

  const countryName = getCountryName(
    country,
    locale,
    ENGLISH_COUNTRY[country] ?? country.toUpperCase()
  )
  const deliveryTime = texts[`product.deliveryTime.${country}`]
  // `translate` hands back the key itself when a text is missing.
  const hasDeliveryTime = deliveryTime && deliveryTime !== `product.deliveryTime.${country}`

  const shippingLine = estimate
    ? shippingEstimateText({
        estimate,
        taxRate,
        countryCode,
        countryName,
        t: (k) => texts[k] ?? k,
      })
    : null

  return (
    <div
      className="flex flex-col gap-1.5 text-sm text-body"
      data-testid="product-delivery-summary"
    >
      <p className="flex items-start gap-2">
        <CalendarClock className="h-4 w-4 mt-0.5 shrink-0 text-ink" aria-hidden />
        <span>
          <strong className="font-semibold text-ink">{texts["product.madeToOrder"]}</strong>
          {hasDeliveryTime && (
            <>
              {" · "}
              <span data-testid="product-delivery-time">
                {texts["product.deliveryTime"]
                  .replace("{country}", countryName)
                  .replace("{time}", deliveryTime)}
              </span>
            </>
          )}
        </span>
      </p>
      {shippingLine && (
        <p className="flex items-start gap-2" data-testid="product-shipping-estimate">
          <Truck className="h-4 w-4 mt-0.5 shrink-0 text-ink" aria-hidden />
          <span>
            {shippingLine}{" "}
            <LocalizedClientLink href="/policies/shipping" className="underline underline-offset-2">
              {texts["product.shippingPolicyLink"]}
            </LocalizedClientLink>
          </span>
        </p>
      )}
    </div>
  )
}
