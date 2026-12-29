import { MessagesSquare } from "lucide-react"
import { getLocale } from "@lib/data/locale-actions"
import { translate } from "@lib/i18n"
import LocalizedClientLink from "@modules/common/components/localized-client-link"
import { projectInquiryHref } from "@lib/util/project-inquiry"

/**
 * Under the buy box: a consultation button for project buyers (hotels,
 * offices, villas). Made to order, delivery time and delivery cost used to be
 * in this box too; they now sit right under the price
 * (`ProductDeliverySummary`), where a buyer reads them with the price.
 *
 * The button opens the contact page as a project inquiry for this product
 * (`@lib/util/project-inquiry`), so the shop knows which piece it is about.
 */
export default async function ProductDeliveryInfo({
  productTitle,
}: {
  /** The product's name as shown on its page */
  productTitle?: string | null
}) {
  const locale = (await getLocale()) || "en"
  const [consultation, hint] = await Promise.all([
    translate("product.consultation", locale),
    translate("product.consultationHint", locale),
  ])

  return (
    <div
      className="flex flex-col gap-3 rounded-lg border border-hairline bg-surface-card p-4 text-sm text-body"
      data-testid="product-delivery-info"
    >
      <div className="flex items-start gap-2">
        <MessagesSquare className="h-5 w-5 shrink-0 text-ink" aria-hidden />
        <div className="flex flex-col gap-2">
          <span>{hint}</span>
          <LocalizedClientLink
            href={projectInquiryHref(productTitle)}
            className="btn-secondary self-start"
            data-testid="product-consultation-button"
          >
            {consultation}
          </LocalizedClientLink>
        </div>
      </div>
    </div>
  )
}
