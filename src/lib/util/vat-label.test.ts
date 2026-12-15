/**
 * Run:  npx tsx src/lib/util/vat-label.test.ts
 */
import assert from "node:assert/strict"

import { getPricesForVariant, getTaxRate } from "./get-product-price"
import { vatLabel } from "./vat-label"

const dict: Record<string, Record<string, string>> = {
  de: { "product.vatIncluded": "inkl. {rate} % MwSt.", "product.netPrice": "(+MwSt.)" },
  en: { "product.vatIncluded": "incl. {rate}% VAT", "product.netPrice": "(+VAT)" },
}
const t = (lang: string) => (key: string) => dict[lang][key] ?? key

assert.equal(vatLabel(t("de"), 20, "de-AT"), "inkl. 20 % MwSt.")
assert.equal(vatLabel(t("de"), 19, "de-DE"), "inkl. 19 % MwSt.")
assert.equal(vatLabel(t("de"), 5.5, "de-DE"), "inkl. 5,5 % MwSt.")
assert.equal(vatLabel(t("en"), 27, "en"), "incl. 27% VAT")
assert.equal(vatLabel(t("de"), null, "de-AT"), "(+MwSt.)", "no VAT known: the old text")
assert.equal(vatLabel(t("de"), 0, "de-AT"), "(+MwSt.)")

// The rate from Medusa's own amounts (live Red Maple, Hungary)
const huf = {
  calculated_amount: 1149000,
  calculated_amount_with_tax: 1459230,
  calculated_amount_without_tax: 1149000,
  original_amount: 1149000,
  original_amount_with_tax: 1459230,
  is_calculated_price_tax_inclusive: false,
  currency_code: "huf",
  calculated_price: { price_list_type: null },
}
assert.equal(getTaxRate(huf), 27)
const hu = getPricesForVariant({ calculated_price: huf }, "hu")!
assert.equal(hu.calculated_price_number, 1459230, "gross amount shown")
assert.equal(hu.original_price_number, 1459230)
assert.equal(hu.tax_rate, 27)

// A market with no VAT (Austria and Germany today): unchanged net price
const eur0 = {
  calculated_amount: 3250,
  calculated_amount_with_tax: 3250,
  calculated_amount_without_tax: 3250,
  original_amount: 3250,
  original_amount_with_tax: 3250,
  currency_code: "eur",
  calculated_price: { price_list_type: null },
}
const at0 = getPricesForVariant({ calculated_price: eur0 }, "at")!
assert.equal(at0.calculated_price_number, 3250)
assert.equal(at0.tax_rate, null)

// Austria at 20 %: the audit's example, 3.250 net = 3.900 gross
const at = getPricesForVariant(
  {
    calculated_price: {
      ...eur0,
      calculated_amount_with_tax: 3900,
      original_amount_with_tax: 3900,
    },
  },
  "at"
)!
assert.equal(at.calculated_price_number, 3900)
assert.equal(at.tax_rate, 20)

// Fetched without a country: no tax figures, the stored price
const bare = getPricesForVariant(
  { calculated_price: { calculated_amount: 3250, original_amount: 3250, currency_code: "eur" } },
  "at"
)!
assert.equal(bare.calculated_price_number, 3250)
assert.equal(bare.tax_rate, null)

// A sale price from an override price list: the struck-through base price is
// shown gross too
const sale = getPricesForVariant(
  {
    calculated_price: {
      calculated_amount: 3000,
      calculated_amount_with_tax: 3600,
      calculated_amount_without_tax: 3000,
      original_amount: 3000,
      original_amount_with_tax: 3600,
      is_calculated_price_price_list: true,
      currency_code: "eur",
      calculated_price: { price_list_type: "sale" },
    },
    prices: [{ amount: 3250, currency_code: "eur", price_list_id: null }],
  },
  "at"
)!
assert.equal(sale.calculated_price_number, 3600)
assert.equal(sale.original_price_number, 3900)

console.log("vat-label: all assertions passed")
