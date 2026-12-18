type LineAmounts = {
  subtotal?: number | null
  original_subtotal?: number | null
  original_total?: number | null
  tax_total?: number | null
  original_tax_total?: number | null
}

/**
 * The amounts a cart or order line shows: VAT included where the line carries
 * VAT, so a line reads like the product page's gross price ("inkl. 20 %
 * MwSt."), else Medusa's net figures as before. Discounts stay out of the
 * line (the totals list them), as the net figures did.
 *
 * `current` is the line before discounts; `original` the same unless a sale
 * price made the line cheaper than its list price.
 */
export function lineItemAmounts(item: LineAmounts): { current: number; original: number } {
  const subtotal = item.subtotal ?? 0
  const originalSubtotal = item.original_subtotal ?? subtotal
  const tax = item.original_tax_total ?? 0

  if (!(tax > 0) || typeof item.original_total !== "number") {
    return { current: subtotal, original: originalSubtotal }
  }

  // Medusa's `original_total` is the line with VAT before discounts; the
  // same VAT share applies to a struck-through list price.
  const gross = item.original_total
  const factor = subtotal > 0 ? gross / subtotal : 1
  return { current: gross, original: Math.round(originalSubtotal * factor * 100) / 100 }
}
