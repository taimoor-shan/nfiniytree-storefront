/**
 * Run:  npx tsx src/lib/util/line-item-amounts.test.ts
 */
import assert from "node:assert/strict"

import { lineItemAmounts } from "./line-item-amounts"

// No VAT on the line: Medusa's net figures, as before
assert.deepEqual(
  lineItemAmounts({ subtotal: 3250, original_subtotal: 3250, original_total: 3250, original_tax_total: 0 }),
  { current: 3250, original: 3250 }
)

// 20 % VAT: the gross line, like the product page
assert.deepEqual(
  lineItemAmounts({ subtotal: 6500, original_subtotal: 6500, original_total: 7800, original_tax_total: 1300 }),
  { current: 7800, original: 7800 }
)

// A discount code does not change the line (the totals show it)
assert.deepEqual(
  lineItemAmounts({ subtotal: 3250, original_total: 3900, original_tax_total: 650, tax_total: 585 }),
  { current: 3900, original: 3900 }
)

// Fields missing (an old order): net
assert.deepEqual(lineItemAmounts({ subtotal: 100 }), { current: 100, original: 100 })

console.log("line-item-amounts: all assertions passed")
