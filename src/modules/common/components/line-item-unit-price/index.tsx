"use client"

import { convertToLocale } from "@lib/util/money"
import { lineItemAmounts } from "@lib/util/line-item-amounts"
import { HttpTypes } from "@medusajs/types"
import { clx } from "@medusajs/ui"
import { useTranslation } from "@lib/i18n/client"

type LineItemUnitPriceProps = {
  item: HttpTypes.StoreCartLineItem | HttpTypes.StoreOrderLineItem
  style?: "default" | "tight"
  currencyCode: string
  countryCode?: string
}

const LineItemUnitPrice = ({
  item,
  style = "default",
  currencyCode,
  countryCode,
}: LineItemUnitPriceProps) => {
  const { t } = useTranslation()
  // VAT included where the line carries VAT, like the product page's price.
  const { current: subtotal, original: original_subtotal } = lineItemAmounts(item)
  const hasReducedPrice = subtotal < original_subtotal

  const percentage_diff = Math.round(
    ((original_subtotal - subtotal) / original_subtotal) * 100
  )

  return (
    <div className="flex flex-col text-muted justify-center h-full">
      {hasReducedPrice && (
        <>
          <p>
            {style === "default" && (
              <span className="text-muted">{t("cart.originalPrice")}</span>
            )}
            <span
              className="line-through"
              data-testid="product-unit-original-price"
            >
              {convertToLocale({
                amount: original_subtotal / item.quantity,
                currency_code: currencyCode,
                countryCode,
              })}
            </span>
          </p>
          {style === "default" && (
            <span className="text-primary-text">-{percentage_diff}%</span>
          )}
        </>
      )}
      <span
        className={clx("text-base-regular", {
          "text-primary-text": hasReducedPrice,
        })}
        data-testid="product-unit-price"
      >
        {convertToLocale({
          amount: subtotal / item.quantity,
          currency_code: currencyCode,
          countryCode,
        })}
      </span>
    </div>
  )
}

export default LineItemUnitPrice
