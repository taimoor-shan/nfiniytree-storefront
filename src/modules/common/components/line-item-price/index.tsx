"use client"

import { getPercentageDiff } from "@lib/util/get-percentage-diff"
import { convertToLocale } from "@lib/util/money"
import { lineItemAmounts } from "@lib/util/line-item-amounts"
import { HttpTypes } from "@medusajs/types"
import { clx } from "@medusajs/ui"
import { useTranslation } from "@lib/i18n/client"

type LineItemPriceProps = {
  item: HttpTypes.StoreCartLineItem | HttpTypes.StoreOrderLineItem
  style?: "default" | "tight"
  currencyCode: string
  countryCode?: string
}

const LineItemPrice = ({
  item,
  style = "default",
  currencyCode,
  countryCode,
}: LineItemPriceProps) => {
  const { t } = useTranslation()
  // VAT included where the line carries VAT, like the product page's price.
  const { current: currentPrice, original: originalPrice } = lineItemAmounts(item)
  const hasReducedPrice = currentPrice < originalPrice

  return (
    <div className="flex flex-col gap-x-2 text-body items-end">
      <div className="text-left">
        {hasReducedPrice && (
          <>
            <p>
              {style === "default" && (
                <span className="text-body">{t("cart.originalPrice")}</span>
              )}
              <span
                className="line-through text-muted"
                data-testid="product-original-price"
              >
                {convertToLocale({
                  amount: originalPrice,
                  currency_code: currencyCode,
                  countryCode,
                })}
              </span>
            </p>
            {style === "default" && (
              <span className="text-primary-text">
                -{getPercentageDiff(originalPrice, currentPrice || 0)}%
              </span>
            )}
          </>
        )}
        <span
          className={clx("text-base-regular", {
            "text-primary-text": hasReducedPrice,
          })}
          data-testid="product-price"
        >
          {convertToLocale({
            amount: currentPrice,
            currency_code: currencyCode,
            countryCode,
          })}
        </span>
      </div>
    </div>
  )
}

export default LineItemPrice
