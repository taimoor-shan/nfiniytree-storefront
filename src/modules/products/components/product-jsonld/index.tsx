import { HttpTypes } from "@medusajs/types"

import { normalizeImageUrl } from "@lib/util/image-url"
import {
  availabilityOf,
  breadcrumbList,
  jsonLdHtml,
  netPrice,
  returnPolicy,
  shippingDetails,
} from "@lib/util/product-schema"
import { getDeliveryEstimate } from "@lib/data/delivery-estimate"
import { getSiteUrl, SITE_NAME } from "@lib/util/seo"

type ProductJsonLdProps = {
  product: HttpTypes.StoreProduct
  /** The URL prefix the page is shown under (`hu`, `en-hu`). */
  market: string
  countryCode: string
  currencyCode: string
}

/**
 * Absolute, publicly-fetchable URL for a media asset.
 *
 * `normalizeImageUrl` deliberately returns a same-origin `/static/...` path so
 * the browser never talks to the Medusa host directly. Structured data has the
 * opposite requirement — Google fetches these URLs out-of-band and cannot
 * resolve a relative path — so the site origin is prepended here.
 */
const toAbsoluteUrl = (url: string | null | undefined): string | null => {
  if (!url) return null
  const normalized = normalizeImageUrl(url)
  if (!normalized) return null
  if (/^https?:\/\//i.test(normalized)) return normalized
  return `${getSiteUrl()}${normalized.startsWith("/") ? "" : "/"}${normalized}`
}

/** Medusa descriptions may contain markup; schema.org `description` is text. */
const toPlainText = (value: string | null | undefined): string | undefined => {
  if (!value) return undefined
  const text = value
    .replace(/<[^>]*>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/\s+/g, " ")
    .trim()
  return text || undefined
}

/**
 * Product structured data (JSON-LD) for the PDP.
 *
 * Only facts that exist in the Medusa record are emitted. There is deliberately
 * no `aggregateRating`, `review`, `priceValidUntil` or delivery time: the store has no review data, and inventing values
 * for the rest to win a richer SERP treatment is exactly the kind of markup that
 * earns a manual action.
 *
 * `itemCondition` is `NewCondition` — accurate for a first-party shop selling
 * newly made pieces.
 */
export default async function ProductJsonLd({
  product,
  market,
  countryCode,
  currencyCode,
}: ProductJsonLdProps) {
  const shipping = shippingDetails(
    await getDeliveryEstimate({
      productId: product.id!,
      countryCode: countryCode.toLowerCase(),
      currencyCode,
    }),
    countryCode
  )
  const productUrl = `${getSiteUrl()}/${market.toLowerCase()}/products/${
    product.handle
  }`

  const images = [
    ...(product.thumbnail ? [product.thumbnail] : []),
    ...(product.images?.map((image) => image.url) ?? []),
  ]
    .map(toAbsoluteUrl)
    .filter((url, index, all): url is string => !!url && all.indexOf(url) === index)

  // A variant carries a price only when the region resolved one, so variants
  // without `calculated_price` are dropped rather than published at price 0.
  // A price of 0 counts as none, as it does on the page ("Price on request").
  const returns = returnPolicy(
    countryCode,
    `${getSiteUrl()}/${market.toLowerCase()}/policies/terms`
  )
  const offers = (product.variants ?? [])
    .map((variant) => {
      const calculated = (variant as any).calculated_price
      const amount = calculated?.calculated_amount
      const currency = calculated?.currency_code

      if (typeof amount !== "number" || amount <= 0 || !currency) {
        return null
      }

      const gtin = variant.ean || variant.upc || variant.barcode || null

      return {
        "@type": "Offer",
        url: productUrl,
        price: amount,
        priceCurrency: currency.toUpperCase(),
        priceSpecification: netPrice(amount, currency.toUpperCase()),
        ...(shipping ? { shippingDetails: shipping } : {}),
        hasMerchantReturnPolicy: returns,
        availability: availabilityOf(variant),
        itemCondition: "https://schema.org/NewCondition",
        seller: { "@type": "Organization", name: SITE_NAME },
        ...(variant.sku ? { sku: variant.sku } : {}),
        ...(gtin ? { gtin } : {}),
        ...(variant.title ? { name: `${product.title} — ${variant.title}` } : {}),
      }
    })
    .filter(Boolean) as Record<string, unknown>[]

  // A single-variant product gets a plain `Offer`; a multi-variant product gets
  // an `AggregateOffer` wrapping the individual offers, which is how Google
  // expects a price range to be expressed.
  const prices = offers.map((offer) => offer.price as number)
  const currency = offers[0]?.priceCurrency as string | undefined

  const offersNode =
    offers.length === 0
      ? undefined
      : offers.length === 1
        ? offers[0]
        : {
            "@type": "AggregateOffer",
            offerCount: offers.length,
            lowPrice: Math.min(...prices),
            highPrice: Math.max(...prices),
            priceCurrency: currency,
            offers,
          }

  // `sku` at the Product level only makes sense when the product is a single
  // SKU; otherwise it lives on each Offer.
  const productSku =
    product.variants?.length === 1 ? product.variants[0].sku : undefined

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.title,
    url: productUrl,
    ...(toPlainText(product.description) || toPlainText(product.subtitle)
      ? {
          description:
            toPlainText(product.description) || toPlainText(product.subtitle),
        }
      : {}),
    ...(images.length ? { image: images } : {}),
    // Infinytree makes the pieces it sells, so the store is the brand. This is
    // not a marketplace reselling third-party goods.
    brand: { "@type": "Brand", name: SITE_NAME },
    ...(productSku ? { sku: productSku } : {}),
    ...(product.material ? { material: product.material } : {}),
    ...(product.weight ? { weight: { "@type": "QuantitativeValue", value: product.weight, unitCode: "KGM" } } : {}),
    ...(product.categories?.[0]?.name
      ? { category: product.categories[0].name }
      : {}),
    ...(offersNode ? { offers: offersNode } : {}),
  }

  const marketUrl = `${getSiteUrl()}/${market.toLowerCase()}`
  const category = product.categories?.[0]
  const breadcrumbs = breadcrumbList([
    { name: SITE_NAME, url: marketUrl },
    ...(category
      ? [{ name: category.name, url: `${marketUrl}/categories/${category.handle}` }]
      : []),
    { name: product.title, url: productUrl },
  ])

  return (
    <>
      {[jsonLd, breadcrumbs].map((value) => (
        <script
          key={value["@type"]}
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: jsonLdHtml(value) }}
        />
      ))}
    </>
  )
}
