/**
 * Run:  npx tsx src/lib/util/delivery-summary.test.ts
 */
import assert from "node:assert/strict"

import { shippingEstimateText } from "./delivery-summary"

const de: Record<string, string> = {
  "product.shippingFrom": "Versand nach {country}: {price}",
  "product.shippingFromRange": "ab {price}",
  "product.shippingExactAtCheckout": "zzgl. MwSt., genauer Preis nach Postleitzahl im Checkout",
  "product.shippingExactAtCheckoutGross": "inkl. MwSt., genauer Preis nach Postleitzahl im Checkout",
}
const t = (k: string) => de[k] ?? k
const nbsp = (s: string) => s.replace(/ /g, " ")

// No VAT charged: the net figure, "zzgl. MwSt." as before
assert.equal(
  nbsp(
    shippingEstimateText({
      estimate: { currency_code: "eur", min: 185, max: 420 },
      taxRate: null,
      countryCode: "at",
      countryName: "Österreich",
      t,
    })
  ),
  "Versand nach Österreich: ab € 185,00 (zzgl. MwSt., genauer Preis nach Postleitzahl im Checkout)"
)

// 20 % VAT: the gross figure
assert.equal(
  nbsp(
    shippingEstimateText({
      estimate: { currency_code: "eur", min: 185, max: 420 },
      taxRate: 20,
      countryCode: "at",
      countryName: "Österreich",
      t,
    })
  ),
  "Versand nach Österreich: ab € 222,00 (inkl. MwSt., genauer Preis nach Postleitzahl im Checkout)"
)

// One zone only: no "ab"
assert.equal(
  nbsp(
    shippingEstimateText({
      estimate: { currency_code: "eur", min: 50, max: 50 },
      taxRate: 19,
      countryCode: "de",
      countryName: "Deutschland",
      t,
    })
  ),
  "Versand nach Deutschland: 59,50 € (inkl. MwSt., genauer Preis nach Postleitzahl im Checkout)"
)

console.log("delivery-summary: all assertions passed")
