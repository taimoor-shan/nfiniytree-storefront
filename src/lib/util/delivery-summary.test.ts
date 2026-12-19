/**
 * Run:  npx tsx src/lib/util/delivery-summary.test.ts
 */
import assert from "node:assert/strict"

import { shippingEstimateText } from "./delivery-summary"

const de: Record<string, string> = {
  "product.shippingFrom": "Versand nach {country}: {price}",
  "product.shippingFromRange": "ab {price}",
  "product.shippingExactAtCheckout": "zzgl. MwSt., genauer Preis nach Postleitzahl im Checkout",
}
const t = (k: string) => de[k] ?? k
const nbsp = (s: string) => s.replace(/[\u00a0\u202f]/g, " ")

// A range of zones: "ab" the cheapest, net, "zzgl. MwSt."
assert.equal(
  nbsp(
    shippingEstimateText({
      estimate: { currency_code: "eur", min: 185, max: 420 },
      countryCode: "at",
      countryName: "Österreich",
      t,
    })
  ),
  "Versand nach Österreich: ab € 185,00 (zzgl. MwSt., genauer Preis nach Postleitzahl im Checkout)"
)

// One zone only: no "ab", and the amount stays net
assert.equal(
  nbsp(
    shippingEstimateText({
      estimate: { currency_code: "eur", min: 50, max: 50 },
      countryCode: "de",
      countryName: "Deutschland",
      t,
    })
  ),
  "Versand nach Deutschland: 50,00 € (zzgl. MwSt., genauer Preis nach Postleitzahl im Checkout)"
)

console.log("delivery-summary: all assertions passed")
