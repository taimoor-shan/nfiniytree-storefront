/**
 * The pure parts of the product and breadcrumb structured data (JSON-LD).
 */
type Stock = {
  manage_inventory?: boolean | null
  allow_backorder?: boolean | null
  inventory_quantity?: number | null
}

/**
 * What Google is told about a variant, matching the buy button: stock is gone
 * but the variant takes orders means the piece is made after it is ordered
 * ("Pre-order" on the page, `PreOrder` here).
 */
export const availabilityOf = (variant: Stock): string => {
  if (!variant.manage_inventory) return "https://schema.org/InStock"
  if ((variant.inventory_quantity || 0) > 0) return "https://schema.org/InStock"
  return variant.allow_backorder
    ? "https://schema.org/PreOrder"
    : "https://schema.org/OutOfStock"
}

/** Every shop sells B2B net, so a price must not be read as including VAT. */
export const netPrice = (price: number, priceCurrency: string) => ({
  "@type": "UnitPriceSpecification",
  price,
  priceCurrency,
  valueAddedTaxIncluded: false,
})

/**
 * What delivering one unit to the market's country costs, from the Shipping
 * rates. A postcode-dependent price is given as its upper bound.
 */
export const shippingDetails = (
  estimate: { min: number; max: number; currency_code: string } | null,
  countryCode: string
) => {
  if (!estimate) return null
  return {
    "@type": "OfferShippingDetails",
    shippingDestination: {
      "@type": "DefinedRegion",
      addressCountry: countryCode.toUpperCase(),
    },
    shippingRate: {
      "@type": "MonetaryAmount",
      ...(estimate.min === estimate.max
        ? { value: estimate.max }
        : { maxValue: estimate.max }),
      currency: estimate.currency_code.toUpperCase(),
    },
  }
}

/**
 * The shop sells to businesses, whose orders are binding: the Terms (§21) give
 * them no withdrawal right, and a return only by written approval or where the
 * law requires it. Change this together with the Terms.
 */
export const returnPolicy = (countryCode: string, termsUrl: string) => ({
  "@type": "MerchantReturnPolicy",
  applicableCountry: countryCode.toUpperCase(),
  returnPolicyCategory: "https://schema.org/MerchantReturnNotPermitted",
  merchantReturnLink: termsUrl,
})

export const breadcrumbList = (crumbs: { name: string; url: string }[]) => ({
  "@context": "https://schema.org",
  "@type": "BreadcrumbList",
  itemListElement: crumbs.map((crumb, index) => ({
    "@type": "ListItem",
    position: index + 1,
    name: crumb.name,
    item: crumb.url,
  })),
})

/** JSON for a `<script>`: `<` escaped so editor text cannot close the element. */
export const jsonLdHtml = (value: unknown): string =>
  JSON.stringify(value).replace(/</g, "\\u003c")
