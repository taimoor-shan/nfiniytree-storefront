"use server"

import { sdk } from "@lib/config"
import { withOrderedOptions } from "@lib/util/option-order"
import { sortProducts } from "@lib/util/sort-products"
import { HttpTypes } from "@medusajs/types"
import { SortOptions } from "@modules/store/components/refinement-list/sort-products"
import { getAuthHeaders } from "./cookies"
import { getCacheOptions, CACHE_TAGS } from "./cache"
import { getRegion, retrieveRegion } from "./regions"

export const listProducts = async ({
  pageParam = 1,
  queryParams,
  countryCode,
  regionId,
}: {
  pageParam?: number
  queryParams?: HttpTypes.FindParams & HttpTypes.StoreProductListParams
  countryCode?: string
  regionId?: string
}): Promise<{
  response: { products: HttpTypes.StoreProduct[]; count: number }
  nextPage: number | null
  queryParams?: HttpTypes.FindParams & HttpTypes.StoreProductListParams
}> => {
  if (!countryCode && !regionId) {
    throw new Error("Country code or region ID is required")
  }

  const limit = queryParams?.limit || 12
  const _pageParam = Math.max(pageParam, 1)
  const offset = _pageParam === 1 ? 0 : (_pageParam - 1) * limit

  let region: HttpTypes.StoreRegion | undefined | null

  if (countryCode) {
    region = await getRegion(countryCode)
  } else {
    region = await retrieveRegion(regionId!)
  }

  if (!region) {
    return {
      response: { products: [], count: 0 },
      nextPage: null,
    }
  }

  const taxCountry =
    countryCode?.toLowerCase() ||
    (region.countries?.length === 1 ? region.countries[0]?.iso_2 : undefined)

  const headers = {
    ...(await getAuthHeaders()),
  }

  const disableCache = process.env.NODE_ENV !== "production"
  const next = disableCache ? undefined : getCacheOptions(CACHE_TAGS.products)

  return sdk.client
    .fetch<{ products: HttpTypes.StoreProduct[]; count: number }>(
      `/store/products`,
      {
        method: "GET",
        query: {
          limit,
          offset,
          region_id: region?.id,
          // With the country Medusa also works out each price's VAT
          // (`calculated_amount_with_tax`), which the pages show: gross prices
          // with the rate (`getPricesForVariant()`). The Europe region holds
          // two countries, so the region alone does not say which VAT applies.
          ...(taxCountry ? { country_code: taxCountry } : {}),
          // `+images.variants.id` hands over, with each picture, the variants it
          // is tied to in the admin (none = shared by all): that is all the
          // product gallery needs to follow the shopper's choice
          // (`src/lib/util/variant-gallery.ts`). `*variants.images` is gone with
          // it: Medusa lists a variant's shared pictures first and repeats every
          // picture once per variant, which this page never read.
          // `+options.values.rank` is the order of each option's values set in
          // the admin; `withOrderedOptions()` below applies it and the order of
          // the options (`metadata.option_order`).
          fields:
            "*variants.calculated_price,*variants.prices,+variants.inventory_quantity,+images.variants.id,+options.values.rank,+metadata,+tags,*categories,",
          ...queryParams,
        },
        headers,
        next,
        cache: disableCache ? "no-store" : "force-cache",
      }
    )
    .then(({ products, count }) => {
      const nextPage = count > offset + limit ? pageParam + 1 : null

      return {
        response: {
          products: products.map(withOrderedOptions),
          count,
        },
        nextPage: nextPage,
        queryParams,
      }
    })
}

/**
 * This will fetch 100 products to the Next.js cache and sort them based on the sortBy parameter.
 * It will then return the paginated products based on the page and limit parameters.
 */
export const listProductsWithSort = async ({
  page = 0,
  queryParams,
  sortBy = "created_at",
  countryCode,
  excludeCollectionIds,
}: {
  page?: number
  queryParams?: HttpTypes.FindParams & HttpTypes.StoreProductParams
  sortBy?: SortOptions
  countryCode: string
  /** Leaves out the products of these collections (the homepage shows them in
   *  their own rail above, so listing them again read as duplicates). */
  excludeCollectionIds?: string[]
}): Promise<{
  response: { products: HttpTypes.StoreProduct[]; count: number }
  nextPage: number | null
  queryParams?: HttpTypes.FindParams & HttpTypes.StoreProductParams
}> => {
  const limit = queryParams?.limit || 12

  const {
    response: { products: listed, count: listedCount },
  } = await listProducts({
    pageParam: 0,
    queryParams: {
      ...queryParams,
      limit: 100,
    },
    countryCode,
  })

  const excluded = new Set(excludeCollectionIds ?? [])
  const products = excluded.size
    ? listed.filter((p) => !p.collection_id || !excluded.has(p.collection_id))
    : listed
  const count = excluded.size ? products.length : listedCount

  const sortedProducts = sortProducts(products, sortBy)

  const pageParam = (page - 1) * limit

  const nextPage = count > pageParam + limit ? pageParam + limit : null

  const paginatedProducts = sortedProducts.slice(pageParam, pageParam + limit)

  return {
    response: {
      products: paginatedProducts,
      count,
    },
    nextPage,
    queryParams,
  }
}