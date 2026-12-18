"use client"

import { Dialog, Transition } from "@headlessui/react"
import { Button, clx } from "@medusajs/ui"
import React, { Fragment, useMemo } from "react"

import useToggleState from "@lib/hooks/use-toggle-state"
import ChevronDown from "@modules/common/icons/chevron-down"
import X from "@modules/common/icons/x"

import { getProductPrice, hasPriceRange } from "@lib/util/get-product-price"
import OptionSelect from "./option-select"
import NotifyMeForm from "@modules/products/components/notify-me-form"
import { HttpTypes } from "@medusajs/types"
import { isSimpleProduct } from "@lib/util/product"
import { useTranslation } from "@/lib/i18n"
import { vatLabel } from "@lib/util/vat-label"

type MobileActionsProps = {
  product: HttpTypes.StoreProduct
  variant?: HttpTypes.StoreProductVariant
  options: Record<string, string | undefined>
  updateOptions: (title: string, value: string) => void
  inStock?: boolean
  /** Nothing can be bought yet (price still to be agreed, nothing in stock):
   *  no option dialog, and the signup is for the product as a whole. */
  notifyForProduct?: boolean
  handleAddToCart: () => void
  isAdding?: boolean
  /** Surfaced here too — the sticky bar is the only add-to-cart control
   *  visible on mobile, so a failure reported only in the desktop block
   *  would be invisible to the shopper who triggered it. */
  addError?: string | null
  show: boolean
  optionsDisabled: boolean
  /** IDs of option values where ALL matching variants are out of stock */
  unavailableValueIds?: Set<string>
  customerEmail?: string
  /** URL country — determines price formatting locale. */
  countryCode?: string
}

const MobileActions: React.FC<MobileActionsProps> = ({
  product,
  variant,
  options,
  updateOptions,
  inStock,
  notifyForProduct,
  handleAddToCart,
  isAdding,
  addError,
  show,
  optionsDisabled,
  unavailableValueIds,
  customerEmail,
  countryCode,
}) => {
  const { state, open, close } = useToggleState()
  const { t, locale } = useTranslation()

  const price = getProductPrice({
    product: product,
    variantId: variant?.id,
    countryCode,
  })

  const selectedPrice = useMemo(() => {
    if (!price) {
      return null
    }
    const { variantPrice, cheapestPrice } = price

    return variantPrice || cheapestPrice || null
  }, [price])

  // Same rule as the price in the buy box: "From <lowest price>" until a
  // variant is picked, when the variants are priced differently.
  const showFrom = !variant && hasPriceRange(product)

  const isSimple = isSimpleProduct(product)
  // With every option greyed out there is nothing to pick in the dialog.
  const showOptionsButton = !isSimple && !notifyForProduct
  const showNotifyMe = !!notifyForProduct || (!!variant && !inStock)

  return (
    <>
      <div
        className={clx("lg:hidden inset-x-0 bottom-0 fixed z-50", {
          "pointer-events-none": !show,
        })}
      >
        <Transition
          as={Fragment}
          show={show}
          enter="ease-in-out duration-300"
          enterFrom="opacity-0"
          enterTo="opacity-100"
          leave="ease-in duration-300"
          leaveFrom="opacity-100"
          leaveTo="opacity-0"
        >
          <div
            className="bg-canvas flex flex-col gap-y-3 justify-center items-center text-large-regular p-4 h-full w-full border-t border-hairline"
            data-testid="mobile-actions"
          >
            <div className="flex items-center gap-x-2">
              <span data-testid="mobile-title">{product.title}</span>
              <span>—</span>
              {selectedPrice ? (
                <div className="flex gap-2 items-center">
                  <div className="flex items-end gap-x-2 text-ink">
                    {selectedPrice.price_type === "sale" && (
                      <p>
                        <span className="line-through text-small-regular">
                          {selectedPrice.original_price}
                        </span>
                      </p>
                    )}
                    <span
                      className={clx({
                        "text-primary-text":
                          selectedPrice.price_type === "sale",
                      })}
                    >
                      {showFrom && (
                        <span data-testid="mobile-price-from">
                          {t("product.from")}{" "}
                        </span>
                      )}
                      {selectedPrice.calculated_price}
                    </span>
                  </div>
                  <span className="text-[10px] text-muted-foreground leading-tight">
                    {vatLabel(t, selectedPrice.tax_rate, locale)}
                  </span>
                </div>
              ) : (
                <span data-testid="mobile-price-on-request">
                  {t("product.priceOnRequest")}
                </span>
              )}
            </div>
            {addError && (
              <p className="text-error text-xs w-full" role="alert">
                {addError}
              </p>
            )}
            <div className={clx("grid grid-cols-2 w-full gap-x-4", {
              "!grid-cols-1": !showOptionsButton
            })}>
              {showOptionsButton && <Button
                onClick={open}
                variant="secondary"
                className="w-full"
                data-testid="mobile-actions-button"
              >
                <div className="flex items-center justify-between w-full">
                  <span>
                    {variant
                      ? Object.values(options).join(" / ")
                      : t("product.selectOptions")}
                  </span>
                  <ChevronDown />
                </div>
              </Button>}
              {showNotifyMe ? (
                <NotifyMeForm
                  key={notifyForProduct ? "product" : variant?.id}
                  productId={product.id}
                  variantId={notifyForProduct ? undefined : variant?.id}
                  defaultEmail={customerEmail}
                  className={notifyForProduct ? undefined : "col-span-2"}
                />
              ) : (
                <Button
                  onClick={handleAddToCart}
                  disabled={
                    !inStock ||
                    !variant ||
                    !variant.calculated_price?.calculated_amount
                  }
                  variant="primary"
                  className="w-full"
                  isLoading={isAdding}
                  data-testid="mobile-cart-button"
                >
                  {!variant
                    ? t("product.selectVariant")
                    : !inStock
                    ? t("product.outOfStock")
                    : // Made to order: tracked stock is gone but the variant
                      // takes orders (same rule as in `product-actions`).
                      variant.manage_inventory &&
                      variant.allow_backorder &&
                      (variant.inventory_quantity || 0) <= 0
                    ? t("product.preOrder")
                    : t("product.addToCart")}
                </Button>
              )}
            </div>
          </div>
        </Transition>
      </div>
      <Transition appear show={state} as={Fragment}>
        <Dialog as="div" className="relative z-[75]" onClose={close}>
          <Transition.Child
            as={Fragment}
            enter="ease-out duration-300"
            enterFrom="opacity-0"
            enterTo="opacity-100"
            leave="ease-in duration-200"
            leaveFrom="opacity-100"
            leaveTo="opacity-0"
          >
            <div className="fixed inset-0 bg-surface-dark bg-opacity-75 backdrop-blur-sm" />
          </Transition.Child>

          <div className="fixed bottom-0 inset-x-0">
            <div className="flex min-h-full h-full items-center justify-center text-center">
              <Transition.Child
                as={Fragment}
                enter="ease-out duration-300"
                enterFrom="opacity-0"
                enterTo="opacity-100"
                leave="ease-in duration-200"
                leaveFrom="opacity-100"
                leaveTo="opacity-0"
              >
                <Dialog.Panel
                  className="w-full h-full transform overflow-hidden text-left flex flex-col gap-y-3"
                  data-testid="mobile-actions-modal"
                >
                  <div className="w-full flex justify-end pr-6">
                    <button
                      onClick={close}
                      className="btn-icon-circular w-12 h-12"
                      data-testid="close-modal-button"
                    >
                      <X />
                    </button>
                  </div>
                  <div className="bg-canvas px-6 py-12">
                    {(product.variants?.length ?? 0) > 0 && (
                      <div className="flex flex-col gap-y-6">
                        {(product.options || []).map((option) => {
                          return (
                            <div key={option.id}>
                              <OptionSelect
                                option={option}
                                current={options[option.id]}
                                updateOption={updateOptions}
                                title={option.title ?? ""}
                                disabled={optionsDisabled}
                                unavailableValueIds={unavailableValueIds}
                              />
                            </div>
                          )
                        })}
                      </div>
                    )}
                  </div>
                </Dialog.Panel>
              </Transition.Child>
            </div>
          </div>
        </Dialog>
      </Transition>
    </>
  )
}

export default MobileActions
