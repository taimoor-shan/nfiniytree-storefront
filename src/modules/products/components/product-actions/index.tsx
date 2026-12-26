"use client"

import { productParams, trackEvent } from "@lib/analytics/ga4"
import { useProductSelection } from "@lib/context/product-selection-context"
import { addToCart } from "@lib/data/cart"
import { useIntersection } from "@lib/hooks/use-in-view"
import { guardRepaint } from "@modules/common/components/repaint-guard"
import {
  isVariantAvailable,
  optionsAsKeymap,
  variantsInOptionOrder,
} from "@lib/util/default-variant"
import {
  getProductPrice,
  hasPriceRange,
  isPriceOnRequest,
} from "@lib/util/get-product-price"
import { HttpTypes } from "@medusajs/types"
import { Button } from "@medusajs/ui"
import Divider from "@modules/common/components/divider"
import OptionSelect from "@modules/products/components/product-actions/option-select"
import { isEqual } from "lodash"
import { useParams, usePathname, useSearchParams } from "next/navigation"
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import ProductPrice from "../product-price"
import MobileActions from "./mobile-actions"
import NotifyMeForm from "@modules/products/components/notify-me-form"
import { useTranslation } from "@/lib/i18n"

type ProductActionsProps = {
  product: HttpTypes.StoreProduct
  region: HttpTypes.StoreRegion
  disabled?: boolean
  customerEmail?: string
  /** Shown right under the price: made to order, delivery time and cost
   *  (`ProductDeliverySummary`, rendered on the server). */
  priceNote?: ReactNode
}

export default function ProductActions({
  product,
  disabled,
  customerEmail,
  priceNote,
}: ProductActionsProps) {
  const pathname = usePathname()
  const searchParams = useSearchParams()
  const { t } = useTranslation()

  // The chosen options live above this component (`ProductSelectionProvider`):
  // the gallery in the other column shows the pictures of the choice, and the
  // page opens on the variant preselected below, worked out on the server.
  const { options, setOptions } = useProductSelection()
  const [isAdding, setIsAdding] = useState(false)
  const [addError, setAddError] = useState<string | null>(null)
  // Announced to assistive tech after a successful add. Sighted users see the
  // cart badge and dropdown update; a screen-reader user previously got nothing
  // at all — the button just stopped spinning.
  const [addedMessage, setAddedMessage] = useState("")
  const [quantity, setQuantity] = useState(1)
  const countryCode = useParams().countryCode as string

  // Nothing can be bought yet: the price is still to be agreed (no variant has
  // one) and nothing is in stock. The options stay on show, greyed out and not
  // selectable, and the visitor asks to be told about the product as a whole.
  const notifyForProduct = useMemo(
    () =>
      (product.variants?.length ?? 0) > 0 &&
      isPriceOnRequest(product) &&
      !product.variants?.some(isVariantAvailable),
    [product]
  )

  // The variants are priced differently: the page opens on "From <lowest
  // price>" and the visitor picks the variant that sets the price. Nothing is
  // preselected then, or the first variant's price would replace the "From"
  // the moment the page loads.
  const priceDependsOnVariant = useMemo(() => hasPriceRange(product), [product])

  // Ref to ensure preselection only runs once on mount, not on every
  // server re-fetch (which would override the user's manual selection).
  const preselectedRef = useRef(false)

  // Preselect the first available variant on mount (or first variant if none
  // available), unless the choice sets the price.
  useEffect(() => {
    if (preselectedRef.current) return
    // Preselecting would show one of the greyed-out options as chosen.
    if (notifyForProduct) return
    // Preselecting would settle the price before the visitor has chosen.
    if (priceDependsOnVariant) return
    if (!product.variants || product.variants.length === 0) return

    const ordered = variantsInOptionOrder(product)
    const firstAvailable = ordered.find(isVariantAvailable) || ordered[0]
    const variantOptions = optionsAsKeymap(firstAvailable.options)
    // The page already opens on this choice (`getDefaultChoice()` made it on the
    // server, for the gallery too). This is for a buy box without that, and it
    // never replaces a choice that has been made.
    setOptions((current) =>
      Object.values(current).some(Boolean) ? current : (variantOptions ?? {})
    )
    preselectedRef.current = true
  }, [product, notifyForProduct, priceDependsOnVariant, setOptions])

  // Compute which option values lead only to unavailable (out-of-stock) variants
  const unavailableOptionValueIds = useMemo(() => {
    if (!product.options || !product.variants) return new Set<string>()

    const unavailable = new Set<string>()

    for (const option of product.options) {
      for (const value of option.values ?? []) {
        // Find all variants that include this option value
        const matchingVariants = product.variants.filter((v: HttpTypes.StoreProductVariant) => {
          const vOpts = optionsAsKeymap(v.options)
          return vOpts[option.id] === value.value
        })

        // Mark as unavailable only if matching variants exist but none are available
        if (
          matchingVariants.length > 0 &&
          !matchingVariants.some(isVariantAvailable)
        ) {
          unavailable.add(value.id)
        }
      }
    }

    return unavailable
  }, [product.variants])

  const selectedVariant = useMemo(() => {
    if (!product.variants || product.variants.length === 0) {
      return
    }

    return product.variants.find((v) => {
      const variantOptions = optionsAsKeymap(v.options)
      return isEqual(variantOptions, options)
    })
  }, [product.variants, options])

  // update the options when a variant is selected
  const setOptionValue = (optionId: string, value: string) => {
    setOptions((prev) => ({
      ...prev,
      [optionId]: value,
    }))
  }

  //check if the selected options produce a valid variant
  const isValidVariant = useMemo(() => {
    return product.variants?.some((v) => {
      const variantOptions = optionsAsKeymap(v.options)
      return isEqual(variantOptions, options)
    })
  }, [product.variants, options])

  useEffect(() => {
    const params = new URLSearchParams(searchParams.toString())
    const value = isValidVariant ? selectedVariant?.id : null

    if (params.get("v_id") === value) {
      return
    }

    if (value) {
      params.set("v_id", value)
    } else {
      params.delete("v_id")
    }

    // `router.replace` used to be called here, which triggers a full RSC
    // roundtrip — on mount (the preselect effect always sets a variant) and
    // again on every option change, each one re-rendering the whole route on
    // the server. Nothing on the server consumes `v_id`: the gallery follows
    // the choice in the browser (`VariantGallery`). `replaceState` keeps the
    // URL shareable and the back/forward history identical without the
    // roundtrip.
    window.history.replaceState(null, "", pathname + "?" + params.toString())
  }, [selectedVariant, isValidVariant])

  // check if the selected variant is in stock
  const inStock = useMemo(() => {
    // If we don't manage inventory, we can always add to cart
    if (selectedVariant && !selectedVariant.manage_inventory) {
      return true
    }

    // If we allow back orders on the variant, we can add to cart
    if (selectedVariant?.allow_backorder) {
      return true
    }

    // If there is inventory available, we can add to cart
    if (
      selectedVariant?.manage_inventory &&
      (selectedVariant?.inventory_quantity || 0) > 0
    ) {
      return true
    }

    // Otherwise, we can't add to cart
    return false
  }, [selectedVariant])

  // Stock is tracked and gone, but the variant takes orders: the piece is made
  // after it is ordered (the trees), so the button says "Pre-order" and a note
  // explains the wait. Mirrors `PreOrder` in `lib/util/product-schema`.
  const madeToOrder = useMemo(
    () =>
      !!selectedVariant?.manage_inventory &&
      !!selectedVariant.allow_backorder &&
      (selectedVariant.inventory_quantity || 0) <= 0,
    [selectedVariant]
  )

  // Max quantity that can be added based on inventory
  const maxQuantity = useMemo(() => {
    if (!selectedVariant) return 1
    if (!selectedVariant.manage_inventory || selectedVariant.allow_backorder) {
      return Infinity
    }
    return selectedVariant.inventory_quantity || 0
  }, [selectedVariant])

  const quantityExceedsStock = quantity > maxQuantity

  // A variant without a price cannot be added: the cart refuses it.
  const hasPrice = !!selectedVariant?.calculated_price?.calculated_amount

  // GA4 `view_item`, once per product page, at the lowest price shown.
  useEffect(() => {
    const { cheapestPrice } = getProductPrice({ product, countryCode })
    trackEvent(
      "view_item",
      productParams(product, {
        amount: cheapestPrice?.calculated_price_number,
        currency_code: cheapestPrice?.currency_code,
      })
    )
    // A server refresh (after an add to cart) hands in a new `product` object
    // for the same product; that is not a new view.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [product.id])

  const actionsRef = useRef<HTMLDivElement>(null)

  const inView = useIntersection(actionsRef, "0px")

  // Add the selected variant to the cart.
  //
  // There is no `router.refresh()` at the end any more: `addToCart` calls
  // `refresh()` server-side, so the action's own response already carries a
  // freshly rendered tree with the server's cart totals. The client refresh
  // was a second full RSC roundtrip for the same result.
  const handleAddToCart = async () => {
    if (!selectedVariant?.id) return null

    setAddError(null)
    setAddedMessage("")
    setIsAdding(true)

    try {
      await addToCart({
        variantId: selectedVariant.id,
        quantity,
        countryCode,
      })
      trackEvent(
        "add_to_cart",
        productParams(
          product,
          {
            amount: selectedVariant.calculated_price?.calculated_amount,
            currency_code: selectedVariant.calculated_price?.currency_code,
          },
          selectedVariant,
          quantity
        )
      )
      setQuantity(1)
      setAddedMessage(
        t("a11y.addedToCart").replace("{product}", product.title)
      )
    } catch (err) {
      // There was no catch here at all, so a rejected `addToCart` skipped
      // `setIsAdding(false)` and left the button spinning indefinitely with no
      // explanation — "loading feels broken", exactly as reported.
      //
      // The message shown is the localized one rather than `err.message`:
      // Next.js redacts server-action errors in production to an opaque
      // digest, so the underlying text is only useful in the console.
      console.error("Add to cart failed", err)
      setAddError(t("product.addToCartError"))
    } finally {
      setIsAdding(false)
      // The header's cart count comes back with the action (see `RepaintGuard`)
      guardRepaint()
    }
  }

  return (
    <>
      <div className="flex flex-col gap-y-2" ref={actionsRef}>
        <div>
          {(product.variants?.length ?? 0) > 0 && (
            <div className="flex flex-col gap-y-4">
              {(product.options || []).map((option) => {
                return (
                  <div key={option.id}>
                    <OptionSelect
                      option={option}
                      current={options[option.id]}
                      updateOption={setOptionValue}
                      title={option.title ?? ""}
                      data-testid="product-options"
                      disabled={!!disabled || isAdding || notifyForProduct}
                      unavailableValueIds={unavailableOptionValueIds}
                    />
                  </div>
                )
              })}
              <Divider />
            </div>
          )}
        </div>

        <ProductPrice
          product={product}
          variant={selectedVariant}
          countryCode={countryCode}
        />

        {priceNote && <div className="mb-3">{priceNote}</div>}

        {quantityExceedsStock && inStock && (
          <p className="text-error text-xs">
            {maxQuantity === 1
              ? t("product.onlyLeft").replace("{count}", String(maxQuantity))
              : t("product.onlyLeftPlural").replace("{count}", String(maxQuantity))}
          </p>
        )}
        {notifyForProduct || (selectedVariant && !inStock) ? (
          <div className="max-w-[350px]">
            <div className="flex flex-col gap-y-4" data-testid="oos-status">
              {/* `role="status"` used to sit on this heading, which overrode its
                  heading semantics — screen readers stopped announcing it as a
                  heading, and because the node only mounts when stock runs out,
                  the live region was never present to announce anything anyway.
                  The permanently-mounted region at the bottom of this component
                  does that job; this is a plain heading again. */}
              <h3 className="text-xl text-error font-medium">
                {t("product.notifyMe.outOfStock")}
              </h3>
              <p className="text-sm text-body">
                {t("product.notifyMe.description")}
              </p>
              <NotifyMeForm
                key={notifyForProduct ? "product" : selectedVariant?.id}
                productId={product.id}
                variantId={notifyForProduct ? undefined : selectedVariant?.id}
                defaultEmail={customerEmail}
                disabled={!!disabled}
              />
            </div>
          </div>
        ) : (
          <div className="flex gap-x-3">
            <div className="flex items-center border border-hairline rounded-md">
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                disabled={isAdding || !!disabled || !inStock || !selectedVariant}
                className="btn-icon-circular w-10 h-10 rounded-l-md text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                aria-label={t("product.decreaseQuantity")}
              >
                −
              </button>
              <span className="w-10 h-10 flex items-center justify-center text-sm font-medium text-ink select-none">
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => q + 1)}
                disabled={isAdding || !!disabled || !inStock || !selectedVariant || quantity >= maxQuantity}
                className="btn-icon-circular w-10 h-10 rounded-r-md text-xs disabled:opacity-50 disabled:cursor-not-allowed"
                aria-label={t("product.increaseQuantity")}
              >
                +
              </button>
            </div>
            <Button
              onClick={handleAddToCart}
              disabled={
                !inStock ||
                !selectedVariant ||
                !!disabled ||
                isAdding ||
                !isValidVariant ||
                !hasPrice ||
                quantityExceedsStock
              }
              variant="primary"
              className="flex-1 h-10"
              isLoading={isAdding}
              data-testid="add-product-button"
            >
              {!selectedVariant && priceDependsOnVariant
                ? t("product.selectVariant")
                : quantityExceedsStock
                ? t("product.notEnoughStock")
                : madeToOrder
                ? t("product.preOrder")
                : t("product.addToCart")}
            </Button>
          </div>
        )}
        {madeToOrder && (
          <p className="text-sm text-body" data-testid="made-to-order-note">
            {t("product.madeToOrderNote")}
          </p>
        )}
        {addError && (
          <p className="text-error text-xs" role="alert">
            {addError}
          </p>
        )}

        {/* Add-to-cart status, announced politely. This region is mounted for
            the life of the component and starts empty — a live region that
            appears at the same moment as its text is frequently missed, because
            the screen reader has nothing to observe a change against. Visually
            hidden: the sighted equivalent is the cart badge and the dropdown
            that opens. */}
        <p className="sr-only" role="status" aria-live="polite">
          {addedMessage}
        </p>
        <MobileActions
          product={product}
          variant={selectedVariant}
          options={options}
          updateOptions={setOptionValue}
          inStock={inStock}
          notifyForProduct={notifyForProduct}
          handleAddToCart={handleAddToCart}
          isAdding={isAdding}
          addError={addError}
          show={!inView}
          optionsDisabled={!!disabled || isAdding}
          unavailableValueIds={unavailableOptionValueIds}
          customerEmail={customerEmail}
          countryCode={countryCode}
        />
      </div>
    </>
  )
}
