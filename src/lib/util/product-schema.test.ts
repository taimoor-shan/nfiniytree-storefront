import assert from "node:assert/strict"
import test from "node:test"

import {
  availabilityOf,
  breadcrumbList,
  jsonLdHtml,
  netPrice,
  returnPolicy,
  shippingDetails,
} from "./product-schema"

test("availability follows the buy button", () => {
  const stock = { manage_inventory: true, allow_backorder: false }
  assert.match(availabilityOf({ ...stock, inventory_quantity: 3 }), /InStock$/)
  assert.match(availabilityOf({ ...stock, inventory_quantity: 0 }), /OutOfStock$/)
  assert.match(
    availabilityOf({ ...stock, allow_backorder: true, inventory_quantity: 0 }),
    /PreOrder$/
  )
  assert.match(availabilityOf({ manage_inventory: false }), /InStock$/)
})

test("prices are marked as net", () => {
  assert.equal(netPrice(100, "EUR").valueAddedTaxIncluded, false)
})

test("a range is given as its upper bound", () => {
  const range = shippingDetails({ min: 80, max: 120, currency_code: "eur" }, "at")
  assert.deepEqual(range?.shippingRate, {
    "@type": "MonetaryAmount",
    maxValue: 120,
    currency: "EUR",
  })
  assert.equal(range?.shippingDestination.addressCountry, "AT")
  const fixed = shippingDetails({ min: 50, max: 50, currency_code: "eur" }, "de")
  assert.equal((fixed?.shippingRate as { value?: number }).value, 50)
  assert.equal(shippingDetails(null, "de"), null)
})

test("breadcrumbs are numbered from one", () => {
  const list = breadcrumbList([
    { name: "A", url: "https://x/a" },
    { name: "B", url: "https://x/b" },
  ])
  assert.deepEqual(
    list.itemListElement.map((item) => item.position),
    [1, 2]
  )
})

test("a closing script tag in a name stays inside the element", () => {
  assert.ok(!jsonLdHtml({ name: "</script>" }).includes("</script>"))
})

test("business orders cannot be returned", () => {
  const policy = returnPolicy("at", "https://x/de-at/policies/terms")
  assert.equal(policy.applicableCountry, "AT")
  assert.match(policy.returnPolicyCategory, /MerchantReturnNotPermitted$/)
})
