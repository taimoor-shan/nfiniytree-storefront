"use server"

import { sdk } from "@lib/config"
import medusaError from "@lib/util/medusa-error"
import { HttpTypes } from "@medusajs/types"
import { refresh, revalidateTag } from "next/cache"
import { redirect } from "next/navigation"
import {
  clearDeliveryCountry,
  getAuthHeaders,
  getCartId,
  removeCartId,
  setCartId,
  setDeliveryCountry,
  setSelectedCountry,
} from "./cookies"
import { CACHE_TAGS } from "./cache"
import { getRegion, listRegions } from "./regions"
import {
  isDeliveryOnRequest,
  onRequestMarket,
} from "@lib/util/delivery-on-request"
import { getLocale } from "@lib/data/locale-actions"
import { marketPrefix } from "@lib/i18n/market"
import { getRequestMarketPrefix } from "./market"
import { listCartShippingMethods } from "./fulfillment"
import { validateVatNumber } from "@lib/util/vat"
import { validatePhoneNumber } from "@lib/util/phone"
import { verifyVatWithTaxID, type TaxIDResult } from "@lib/util/taxid"
import { translate } from "@/lib/i18n"
import {
  createCustomerAccount,
  retrieveCustomer,
  updateCustomer,
} from "./customer"
import { knownErrorKey } from "./localize-error"
import { attachCartToAccount, emailHasAccount } from "./checkout-account"

const DEFAULT_CART_FIELDS =
  "*items, *items.tax_lines, *region, *items.product, *items.variant, *items.variant.options, *items.variant.images, *items.thumbnail, *items.metadata, +items.total, +items.original_total, +items.original_tax_total, *promotions, *shipping_methods, *shipping_methods.tax_lines, *shipping_address"

// The shipping profile (pallet, carton) of every product and of every delivery
// chosen. A cart needs one delivery per profile; see `@lib/util/deliveries`.
const DELIVERY_CART_FIELDS =
  "items.variant.product.shipping_profile.id, shipping_methods.shipping_option.shipping_profile_id"

/**
 * Retrieves a cart by its ID. If no ID is provided, it will use the cart ID from the cookies.
 * @param cartId - optional - The ID of the cart to retrieve.
 * @returns The cart object if found, or null if not found.
 */
export async function retrieveCart(cartId?: string, fields?: string) {
  const id = cartId || (await getCartId())
  fields ??= DEFAULT_CART_FIELDS

  if (!id) {
    return null
  }

  const headers = {
    ...(await getAuthHeaders()),
  }

  return await sdk.client
    .fetch<HttpTypes.StoreCartResponse>(`/store/carts/${id}`, {
      method: "GET",
      query: {
        fields,
      },
      headers,
      cache: "no-store",
    })
    .then(({ cart }: { cart: HttpTypes.StoreCart }) => {
      return cart
    })
    .catch((e) => {
      return null
    })
}

/**
 * The cart with what the cart page and the checkout need to know which
 * deliveries it requires: a pallet product and a carton product are delivered
 * (and paid) separately.
 */
export async function retrieveCartForCheckout(cartId?: string) {
  return retrieveCart(cartId, `${DEFAULT_CART_FIELDS}, ${DELIVERY_CART_FIELDS}`)
}

/**
 * Ensures the cart has a shipping address with the correct country code,
 * then fetches available shipping options and auto-selects if there is
 * exactly one. This triggers Medusa's server-side totals recalculation
 * so shipping cost and tax appear before checkout.
 */
async function ensureCartShippingCountry(
  cartId: string,
  countryCode: string,
  currentShippingAddress?: HttpTypes.StoreCartAddress | null,
  currentShippingMethods?: HttpTypes.StoreCartShippingMethod[] | null
) {
  const headers = {
    ...(await getAuthHeaders()),
  }

  if (!currentShippingAddress?.country_code) {
    await sdk.store.cart.update(
      cartId,
      { shipping_address: { country_code: countryCode } },
      {},
      headers
    )
  }

  if (currentShippingMethods?.length) {
    return
  }

  const shippingOptions = await listCartShippingMethods(cartId)

  if (shippingOptions && shippingOptions.length === 1) {
    await sdk.store.cart.addShippingMethod(
      cartId,
      { option_id: shippingOptions[0].id },
      {},
      headers
    )
  }
}

export async function getOrSetCart(countryCode: string) {
  const region = await getRegion(countryCode)

  if (!region) {
    throw new Error(`Region not found for country code: ${countryCode}`)
  }

  let cart = await retrieveCart(undefined, "id,region_id,shipping_address,shipping_methods")

  const headers = {
    ...(await getAuthHeaders()),
  }

  if (!cart) {
    const locale = await getLocale()
    const cartResp = await sdk.store.cart.create(
      { region_id: region.id, locale: locale && locale !== "en" ? locale : undefined },
      {},
      headers
    )
    cart = cartResp.cart

    await setCartId(cart.id)

    await ensureCartShippingCountry(cart.id, countryCode)
  }

  if (cart && cart?.region_id !== region.id) {
    await sdk.store.cart.update(cart.id, { region_id: region.id }, {}, headers)
    await ensureCartShippingCountry(
      cart.id,
      countryCode,
      cart.shipping_address,
      cart.shipping_methods
    )
  }

  return cart
}

export async function updateCart(data: HttpTypes.StoreUpdateCart) {
  const cartId = await getCartId()

  if (!cartId) {
    throw new Error("No existing cart found, please create one before updating")
  }

  const headers = {
    ...(await getAuthHeaders()),
  }

  return sdk.store.cart
    .update(cartId, data, {}, headers)
    .then(async ({ cart }: { cart: HttpTypes.StoreCart }) => {
      // Every cart mutation used to call `revalidateTag(products, "max")` plus
      // `revalidatePath("/", "layout")`. Neither describes what happened:
      // changing a cart does not change the catalogue, and `revalidatePath("/",
      // "layout")` invalidates the `_N_T_/layout` soft tag that *every* route
      // inherits — so one add-to-cart dropped the cached product data for the
      // whole site and, client-side, evicted the entire prefetch cache
      // (`invalidateEntirePrefetchCache`, only reached by the
      // StaticAndDynamic revalidation kind).
      //
      // What the UI actually needs is the current route re-rendered on the
      // server so the cart badge and totals come back fresh. That is exactly
      // `refresh()`: it marks the action DynamicOnly, so the action response
      // still carries a freshly rendered RSC payload — cart reads are
      // `cache: "no-store"`, so those totals are re-fetched from Medusa and
      // stay server-authoritative — while leaving cached data and the prefetch
      // cache alone.
      //
      // In a production build the browser does not always paint that payload;
      // `guardRepaint()` (modules/common/components/repaint-guard) is what makes
      // it. Every client call site of these cart actions runs it afterwards.
      refresh()
      return cart
    })
    .catch((err) => {
      return medusaError(err)
    })
}

export async function addToCart({
  variantId,
  quantity,
  countryCode,
}: {
  variantId: string
  quantity: number
  countryCode: string
}) {
  if (!variantId) {
    throw new Error("Missing variant ID when adding to cart")
  }

  const cart = await getOrSetCart(countryCode)

  if (!cart) {
    throw new Error("Error retrieving or creating cart")
  }

  const headers = {
    ...(await getAuthHeaders()),
  }

  await sdk.store.cart
    .createLineItem(
      cart.id,
      {
        variant_id: variantId,
        quantity,
      },
      {},
      headers
    )
    .then(async () => {
      // See `updateCart` above for why this is `refresh()` and not
      // `revalidateTag(products) + revalidatePath("/", "layout")`.
      refresh()
    })
    .catch(medusaError)
}

export async function updateLineItem({
  lineId,
  quantity,
}: {
  lineId: string
  quantity: number
}) {
  if (!lineId) {
    throw new Error("Missing lineItem ID when updating line item")
  }

  const cartId = await getCartId()

  if (!cartId) {
    throw new Error("Missing cart ID when updating line item")
  }

  const headers = {
    ...(await getAuthHeaders()),
  }

  await sdk.store.cart
    .updateLineItem(cartId, lineId, { quantity }, {}, headers)
    .then(async () => {
      // See `updateCart` above.
      refresh()
    })
    .catch(medusaError)
}

export async function deleteLineItem(lineId: string) {
  if (!lineId) {
    throw new Error("Missing lineItem ID when deleting line item")
  }

  const cartId = await getCartId()

  if (!cartId) {
    throw new Error("Missing cart ID when deleting line item")
  }

  const headers = {
    ...(await getAuthHeaders()),
  }

  await sdk.store.cart
    .deleteLineItem(cartId, lineId, {}, headers)
    .then(async () => {
      // See `updateCart` above.
      refresh()
    })
    .catch(medusaError)
}

export async function setShippingMethod({
  cartId,
  shippingMethodId,
}: {
  cartId: string
  shippingMethodId: string
}) {
  const headers = {
    ...(await getAuthHeaders()),
  }

  return sdk.store.cart
    .addShippingMethod(cartId, { option_id: shippingMethodId }, {}, headers)
    .then(async () => {
      revalidateTag(CACHE_TAGS.products, "max")
    })
    .catch(medusaError)
}

export async function initiatePaymentSession(
  cart: HttpTypes.StoreCart,
  data: HttpTypes.StoreInitializePaymentSession
) {
  const headers = {
    ...(await getAuthHeaders()),
  }

  return sdk.store.payment
    .initiatePaymentSession(cart, data, {}, headers)
    .then(async (resp) => {
      revalidateTag(CACHE_TAGS.products, "max")
      return resp
    })
    .catch(medusaError)
}

/**
 * What applying or removing promotion codes came to, for the promo box.
 *
 * A refusal is a RESULT, not an exception. In a production build Next replaces
 * the message of any error a Server Action throws with "An error occurred in
 * the Server Components render. The specific message is omitted in production
 * builds…", so a mistyped code used to show the visitor that and nothing else
 * (`next dev` shows the real message, which is why it was never seen while
 * developing). A returned value reaches the browser unchanged.
 */
export type PromotionResult = { ok: true } | { ok: false; error: string }

/**
 * Applies the promotion codes to the visitor's cart. Medusa replaces the cart's
 * codes with the list, so removing a code is applying the list without it.
 *
 * Never throws for what a visitor can cause: a code the shop does not know, or
 * knows but cannot use on this cart, comes back as `{ ok: false, error }` with
 * a sentence in their language. Anything unexpected says so generically, and
 * the details go to the server log.
 */
export async function applyPromotions(
  codes: string[]
): Promise<PromotionResult> {
  const locale = await getLocale()
  const cartId = await getCartId()

  if (!cartId) {
    console.error("[promotions] no cart cookie to apply the codes to")
    return {
      ok: false,
      error: await translate("account.errorOccurred", locale),
    }
  }

  const headers = {
    ...(await getAuthHeaders()),
  }

  let promotionsOnCart: HttpTypes.StoreCartPromotion[] | undefined
  try {
    const { cart } = await sdk.store.cart.update(
      cartId,
      { promo_codes: codes },
      {},
      headers
    )
    promotionsOnCart = cart?.promotions
  } catch (error: any) {
    const key = knownErrorKey(error)
    // A mistyped code is an everyday event; anything else is worth a log line
    if (!key) {
      console.error(
        "[promotions] Medusa did not take the codes:",
        error?.message ?? error
      )
    }
    return {
      ok: false,
      error: await translate(key ?? "account.errorOccurred", locale),
    }
  }

  // `revalidateTag(products, "max")` used to stand here. It marks cached
  // product data stale-while-revalidate and, by design, does not make the
  // action return a fresh render of the page, so a code Medusa had applied
  // showed on the cart page only after a manual reload. A promotion does not
  // touch product data; what the page needs is the cart re-read. See
  // `updateCart` above for why that is `refresh()`.
  refresh()

  // Medusa takes a code it knows without a word even when it cannot use it:
  // none of the cart's items is discountable, or a rule of the promotion (a
  // minimum spend, a region…) is not met. The code is then simply missing from
  // the cart it sends back, and the visitor, seeing nothing happen, took the
  // code for broken. An answer with no list of promotions proves nothing, so
  // only a list that lacks a code counts.
  if (Array.isArray(promotionsOnCart)) {
    const applied = new Set(promotionsOnCart.map((promotion) => promotion.code))
    if (codes.some((code) => !applied.has(code))) {
      return {
        ok: false,
        error: await translate("checkout.promoCodeNotApplicable", locale),
      }
    }
  }

  return { ok: true }
}

export async function applyGiftCard(code: string) {
  //   const cartId = getCartId()
  //   if (!cartId) return "No cartId cookie found"
  //   try {
  //     await updateCart(cartId, { gift_cards: [{ code }] }).then(() => {
  //       revalidateTag("cart")
  //     })
  //   } catch (error: any) {
  //     throw error
  //   }
}

export async function removeDiscount(code: string) {
  // const cartId = getCartId()
  // if (!cartId) return "No cartId cookie found"
  // try {
  //   await deleteDiscount(cartId, code)
  //   revalidateTag("cart")
  // } catch (error: any) {
  //   throw error
  // }
}

export async function removeGiftCard(
  codeToRemove: string,
  giftCards: any[]
  // giftCards: GiftCard[]
) {
  //   const cartId = getCartId()
  //   if (!cartId) return "No cartId cookie found"
  //   try {
  //     await updateCart(cartId, {
  //       gift_cards: [...giftCards]
  //         .filter((gc) => gc.code !== codeToRemove)
  //         .map((gc) => ({ code: gc.code })),
  //     }).then(() => {
  //       revalidateTag("cart")
  //     })
  //   } catch (error: any) {
  //     throw error
  //   }
}

export async function submitPromotionForm(
  currentState: unknown,
  formData: FormData
) {
  const code = formData.get("code") as string
  const result = await applyPromotions([code])
  return result.ok ? undefined : result.error
}

// TODO: Pass a POJO instead of a form entity here
export async function setAddresses(currentState: unknown, formData: FormData) {
  try {
    if (!formData) {
      throw new Error("No form data found when setting addresses")
    }
    const cartId = await getCartId()
    if (!cartId) {
      throw new Error("No existing cart found when setting addresses")
    }

    const locale = await getLocale()

    const customerType = String(formData.get("customer_type") ?? "b2c")
    const isBusiness = customerType === "b2b"
    const salutation = String(formData.get("salutation") ?? "").trim()

    const countryCode = String(
      formData.get("shipping_address.country_code") ?? ""
    ).toLowerCase()

    const company = String(
      formData.get("shipping_address.company") ?? ""
    ).trim()
    const sameAsBilling = formData.get("same_as_billing")

    // Company is required for business customers only (Vitra-style toggle)
    if (isBusiness && !company) {
      throw new Error(await translate("checkout.companyRequired", locale))
    }

    if (sameAsBilling !== "on") {
      const billingCompany = String(
        formData.get("billing_address.company") ?? ""
      ).trim()
      if (isBusiness && !billingCompany) {
        throw new Error(await translate("checkout.companyRequired", locale))
      }
    }

    // VAT is collected and verified for business customers only
    let vatNumber = ""
    let verification: TaxIDResult | null = null
    if (isBusiness) {
      vatNumber = String(formData.get("vat_number") ?? "").trim()
      if (!vatNumber) {
        throw new Error(await translate("checkout.vatNumberRequired", locale))
      }

      const vatError = validateVatNumber(countryCode, vatNumber)
      if (vatError) {
        throw new Error(vatError)
      }

      // VIES verification via TaxID.dev (shared cache — typically a cache hit
      // when the client-side blur already verified this VAT before submit)
      verification = await verifyVatWithTaxID(countryCode, vatNumber)
      if (verification.status === "invalid") {
        throw new Error(
          `VAT number is not registered in VIES for ${countryCode.toUpperCase()}`
        )
      }
      // service_unavailable: fail-open — allow checkout, no rejection
    }

    // A signed-in customer already has an account: the form shows them no
    // password field, so none is asked for and no second account is made.
    const customer = await retrieveCustomer()

    // A signed-out visitor whose email already has an account is a returning
    // customer: no password, no second account, and the cart is put on their
    // account once it carries the email (below). The form leaves out the
    // password fields for them already; this is the check that counts. When it
    // can't be made (null) the password rule holds as before, and Medusa's
    // refusal of a registered email still tells them to sign in.
    const email = String(formData.get("email") ?? "").trim()
    const returningEmail =
      !customer && !!email && (await emailHasAccount(email)) === true

    // Dynamic account creation: business customers must create an account,
    // private customers can opt in via "Create customer account".
    const createAccount = formData.get("create_customer_account") === "on"
    const wantsAccount =
      !customer && !returningEmail && (isBusiness || createAccount)
    const password = String(formData.get("password") ?? "")
    const passwordRepeat = String(formData.get("password_repeat") ?? "")

    if (wantsAccount) {
      if (
        !password ||
        password.length < 8 ||
        !/\d/.test(password) ||
        !/[a-zA-Z]/.test(password)
      ) {
        throw new Error(await translate("checkout.passwordRule", locale))
      }

      if (password !== passwordRepeat) {
        throw new Error(await translate("account.passwordsDoNotMatch", locale))
      }
    }

    // Phone format validation (optional field, but validated when filled)
    const phoneResult = validatePhoneNumber(
      countryCode,
      String(formData.get("shipping_address.phone") ?? "")
    )
    if (!phoneResult.valid) {
      throw new Error(
        `${await translate("checkout.phoneInvalid", locale)} ${await translate("checkout.phoneFormatHint", locale)} ${phoneResult.example}`
      )
    }

    if (sameAsBilling !== "on") {
      const billingPhoneResult = validatePhoneNumber(
        countryCode,
        String(formData.get("billing_address.phone") ?? "")
      )
      if (!billingPhoneResult.valid) {
        throw new Error(
          `${await translate("checkout.phoneInvalid", locale)} ${await translate("checkout.phoneFormatHint", locale)} ${billingPhoneResult.example}`
        )
      }
    }

    // Person-level attributes collected at checkout — stored on the customer
    // (metadata) and mirrored on the shipping address so order emails keep
    // reading them from `shipping_address.metadata` as before.
    const customerMetadata = {
      salutation: salutation || null,
      customer_type: customerType,
      ...(isBusiness ? { vat_number: vatNumber } : {}),
    }

    // Keep the signed-in customer's record in sync with the checkout form.
    if (customer) {
      const existingMetadata = (customer.metadata || {}) as Record<
        string,
        any
      >
      await updateCustomer({
        first_name: formData.get("shipping_address.first_name") as string,
        last_name: formData.get("shipping_address.last_name") as string,
        phone: formData.get("shipping_address.phone") as string,
        company_name: company || customer.company_name,
        metadata: { ...existingMetadata, ...customerMetadata },
      })
    }

    const data = {
      shipping_address: {
        first_name: formData.get("shipping_address.first_name"),
        last_name: formData.get("shipping_address.last_name"),
        address_1: formData.get("shipping_address.address_1"),
        address_2: formData.get("shipping_address.address_2") ?? "",
        company: formData.get("shipping_address.company"),
        postal_code: formData.get("shipping_address.postal_code"),
        city: formData.get("shipping_address.city"),
        country_code: formData.get("shipping_address.country_code"),
        province: formData.get("shipping_address.province"),
        phone: formData.get("shipping_address.phone"),
        metadata: {
          vat_number: vatNumber,
          vat_company_name: verification?.company_name || "",
          vat_validation_request_id: verification?.request_id || "",
          vat_validation_timestamp: isBusiness
            ? new Date().toISOString()
            : "",
          salutation,
          customer_type: customerType,
        },
      },
      email: formData.get("email"),
    } as any

    if (sameAsBilling === "on") data.billing_address = data.shipping_address

    if (sameAsBilling !== "on")
      data.billing_address = {
        first_name: formData.get("billing_address.first_name"),
        last_name: formData.get("billing_address.last_name"),
        address_1: formData.get("billing_address.address_1"),
        address_2: formData.get("billing_address.address_2") ?? "",
        company: formData.get("billing_address.company"),
        postal_code: formData.get("billing_address.postal_code"),
        city: formData.get("billing_address.city"),
        country_code: formData.get("billing_address.country_code"),
        province: formData.get("billing_address.province"),
        phone: formData.get("billing_address.phone"),
      }
    await updateCart(data)

    // The order is to land in the returning customer's account and credit
    // their sales rep. Medusa ties a fresh cart to the account by itself, but
    // not one that already had another email; this puts it right either way.
    if (returningEmail) {
      await attachCartToAccount(cartId)
    }

    // Create the account after the cart addresses are set — the guest cart
    // is transferred to the new customer inside createCustomerAccount.
    if (wantsAccount) {
      await createCustomerAccount({
        email: String(formData.get("email") ?? ""),
        password,
        first_name: String(
          formData.get("shipping_address.first_name") ?? ""
        ),
        last_name: String(formData.get("shipping_address.last_name") ?? ""),
        phone: String(formData.get("shipping_address.phone") ?? ""),
        company_name: company || undefined,
        metadata: customerMetadata,
      }).catch(async (error) => {
        // A visitor who is signed out but whose email already has an account
        // is shown the password fields (the form cannot know) and Medusa
        // refuses the registration, creating nothing: say so in their
        // language instead of in Medusa's English.
        const key = knownErrorKey(error)
        throw key ? new Error(await translate(key, locale)) : error
      })

      // Complete the freshly created profile: persist the checkout addresses
      // in the customer's address book. Identical shipping/billing become a
      // single address flagged as default for both.
      const headers = { ...(await getAuthHeaders()) }

      const shippingAddressPayload = {
        first_name: String(
          formData.get("shipping_address.first_name") ?? ""
        ),
        last_name: String(formData.get("shipping_address.last_name") ?? ""),
        company: company || undefined,
        address_1: String(formData.get("shipping_address.address_1") ?? ""),
        address_2: String(formData.get("shipping_address.address_2") ?? ""),
        postal_code: String(
          formData.get("shipping_address.postal_code") ?? ""
        ),
        city: String(formData.get("shipping_address.city") ?? ""),
        province: String(formData.get("shipping_address.province") ?? ""),
        country_code: String(
          formData.get("shipping_address.country_code") ?? ""
        ),
        phone: String(formData.get("shipping_address.phone") ?? ""),
        metadata: {
          vat_number: vatNumber,
          salutation,
          customer_type: customerType,
        },
      }

      if (sameAsBilling === "on") {
        await sdk.store.customer.createAddress(
          {
            ...shippingAddressPayload,
            is_default_shipping: true,
            is_default_billing: true,
          },
          {},
          headers
        )
      } else {
        await sdk.store.customer.createAddress(
          {
            ...shippingAddressPayload,
            is_default_shipping: true,
            is_default_billing: false,
          },
          {},
          headers
        )
        await sdk.store.customer.createAddress(
          {
            first_name: String(
              formData.get("billing_address.first_name") ?? ""
            ),
            last_name: String(
              formData.get("billing_address.last_name") ?? ""
            ),
            company:
              String(formData.get("billing_address.company") ?? "").trim() ||
              undefined,
            address_1: String(
              formData.get("billing_address.address_1") ?? ""
            ),
            address_2: String(
              formData.get("billing_address.address_2") ?? ""
            ),
            postal_code: String(
              formData.get("billing_address.postal_code") ?? ""
            ),
            city: String(formData.get("billing_address.city") ?? ""),
            province: String(formData.get("billing_address.province") ?? ""),
            country_code: String(
              formData.get("billing_address.country_code") ?? ""
            ),
            phone: String(formData.get("billing_address.phone") ?? ""),
            metadata: {
              vat_number: vatNumber,
              salutation,
              customer_type: customerType,
            },
            is_default_shipping: false,
            is_default_billing: true,
          },
          {},
          headers
        )
      }
    }
  } catch (e: any) {
    return e.message
  }

  // The chosen country in the language the visitor is reading, as for
  // `placeOrder`: a bare `/at/...` would only be repaired by the proxy.
  const shippingCountry = String(
    formData.get("shipping_address.country_code") ?? ""
  ).toLowerCase()
  const prefix = shippingCountry
    ? marketPrefix(shippingCountry, await getLocale())
    : await getRequestMarketPrefix()
  redirect(`${prefix ? `/${prefix}` : ""}/checkout?step=delivery`)
}

/**
 * Places an order for a cart. If no cart ID is provided, it will use the cart ID from the cookies.
 * @param cartId - optional - The ID of the cart to place an order for.
 * @returns The cart object if the order was successful, or null if not.
 */
export async function placeOrder(cartId?: string) {
  const id = cartId || (await getCartId())

  if (!id) {
    throw new Error("No existing cart found when placing an order")
  }

  const headers = {
    ...(await getAuthHeaders()),
  }

  const cartRes = await sdk.store.cart
    .complete(id, {}, headers)
    .then(async (cartRes) => {
      revalidateTag(CACHE_TAGS.products, "max")
      return cartRes
    })
    .catch(medusaError)

  if (cartRes?.type === "order") {
    const countryCode =
      cartRes.order.shipping_address?.country_code?.toLowerCase()

    removeCartId()
    // The order's country, in the language the visitor is reading. Without a
    // shipping country the proxy picks the market.
    const prefix = countryCode
      ? marketPrefix(countryCode, await getLocale())
      : await getRequestMarketPrefix()
    redirect(
      `${prefix ? `/${prefix}` : ""}/order/${cartRes?.order.id}/confirmed`
    )
  }

  return cartRes.cart
}

/**
 * Switches the visitor to another country (region, cart, cookie) and revalidates
 * the regions/products caches, without navigating. For callers that load the
 * new URL themselves (`goToMarket()`), e.g. when the language changes too.
 */
export async function switchRegion(countryCode: string) {
  const cartId = await getCartId()
  const region = await getRegion(countryCode)

  if (!region) {
    throw new Error(`Region not found for country code: ${countryCode}`)
  }

  // Persist the user's country choice so the middleware can honor it on
  // subsequent visits to unprefixed URLs.
  await setSelectedCountry(countryCode)

  if (cartId) {
    try {
      await updateCart({ region_id: region.id })
      await ensureCartShippingCountry(cartId, countryCode, null, null)
      // Region switching genuinely does invalidate cached product data —
      // prices are region-scoped. Unlike the cart mutations above, this
      // `revalidateTag` is load-bearing: keep it.
      revalidateTag(CACHE_TAGS.products, "max")
    } catch (error: any) {
      const message = String(error?.message || "")
      if (message.includes("already completed")) {
        await removeCartId()
        await getOrSetCart(countryCode)
      } else {
        throw error
      }
    }
  }

  revalidateTag(CACHE_TAGS.regions, "max")
  revalidateTag(CACHE_TAGS.products, "max")

  // A country the shop delivers to replaces a country on request chosen before
  await clearDeliveryCountry()
}

/**
 * A country on request chosen in the country popup or the header: a European
 * country the shop has no region for, so no market of its own. The visitor is
 * moved to a euro market if they are not in one (`onRequestMarket`: never
 * forint prices), and the choice is remembered so the header names the
 * country and the checkout opens as a delivery quote request for it.
 *
 * Returns the market to open, which the caller loads with `goToMarket()` (a
 * full load, so the header reads the new choice).
 */
export async function chooseOnRequestCountry(
  countryCode: string,
  currentCountry: string
): Promise<string> {
  const regions = await listRegions()
  const code = countryCode.toLowerCase()

  if (!isDeliveryOnRequest(code, regions)) {
    throw new Error(`Not a country on request: ${countryCode}`)
  }

  const market = onRequestMarket(regions, currentCountry) ?? currentCountry
  if (market !== currentCountry) {
    // Clears an earlier choice, so the new one is set after it
    await switchRegion(market)
  }
  await setDeliveryCountry(code)

  return market
}

/**
 * Switches to another country and opens the same page there, keeping the
 * language the visitor is reading (`/en-hu/store` → `/en-at/store`).
 */
export async function updateRegion(countryCode: string, currentPath: string) {
  await switchRegion(countryCode)

  redirect(`/${marketPrefix(countryCode, await getLocale())}${currentPath}`)
}

export async function listCartOptions() {
  const cartId = await getCartId()
  const headers = {
    ...(await getAuthHeaders()),
  }

  return await sdk.client.fetch<{
    shipping_options: HttpTypes.StoreCartShippingOption[]
  }>("/store/shipping-options", {
    query: { cart_id: cartId },
    headers,
    cache: "no-store",
  })
}