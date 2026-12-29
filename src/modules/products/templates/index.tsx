import { getMarketPrefix } from "@lib/data/market"
import React, { Suspense } from "react"
import Features from "@modules/home/components/features"

import VariantGallery from "@modules/products/components/image-gallery/variant-gallery"
import ProductOnboardingCta from "@modules/products/components/product-onboarding-cta"
import ProductDeliveryInfo from "@modules/products/components/product-delivery-info"
import ProductInfoBlocks from "@modules/products/components/product-info-blocks"
import ProductJsonLd from "@modules/products/components/product-jsonld"
import ProductTabs from "@modules/products/components/product-tabs"
import RelatedProducts from "@modules/products/components/related-products"
import ProductInfo from "@modules/products/templates/product-info"
import SkeletonRelatedProducts from "@modules/skeletons/templates/skeleton-related-products"
import SkeletonProductActions from "@modules/skeletons/components/skeleton-product-actions"
import { notFound } from "next/navigation"
import { HttpTypes } from "@medusajs/types"
import { ProductSelectionProvider } from "@lib/context/product-selection-context"
import { getLocale } from "@lib/data/locale-actions"
import { getDefaultChoice } from "@lib/util/default-variant"
import { getProductVideo } from "@lib/util/product-video"

import ProductActionsWrapper from "./product-actions-wrapper"

type ProductTemplateProps = {
  product: HttpTypes.StoreProduct
  region: HttpTypes.StoreRegion
  countryCode: string
}

const ProductTemplate: React.FC<ProductTemplateProps> = async ({
  product,
  region,
  countryCode,
}) => {
  if (!product || !product.id) {
    return notFound()
  }

  // Resolve the locale server-side so the client component receives
  // a stable value — avoids hydration mismatches caused by the SSR
  // fallback (document === undefined → "en") disagreeing with the
  // client's cookie-based detection.
  const locale = (await getLocale()) || "en"

  return (
    <>
      {/* Product structured data. Rendered from the same server-fetched, priced
          product the page displays, so the markup can never drift from what a
          shopper sees. */}
      {/* Its own boundary: the delivery cost it asks for must not hold up
          the page. */}
      <Suspense fallback={null}>
        <ProductJsonLd
          product={product}
          market={await getMarketPrefix(countryCode)}
          countryCode={countryCode}
          currencyCode={region.currency_code}
        />
      </Suspense>

      {/* The gallery on the left shows the pictures of the plant chosen in the
          buy box on the right, so both sit under the one choice. The page opens
          on the variant the buy box preselects, worked out here on the server
          with the same rule, so the first paint already shows its pictures. */}
      <ProductSelectionProvider initialOptions={getDefaultChoice(product)}>
        <div
          className="content-container flex flex-col small:flex-row small:items-start sm:pt-12 pt-8 gap-y-8 small:gap-x-10 relative"
          data-testid="product-container"
        >
          {/* Left Column - Image Gallery */}
          <div className="block w-full small:w-[55%] small:sticky small:top-28">
            <VariantGallery
              product={product}
              productTitle={product.title}
              video={getProductVideo(product)}
            />
          </div>

          {/* Right Column - Product Details sticky wrapper */}
          <div className="flex flex-col w-full small:w-[45%] gap-y-10">
            <ProductInfo product={product} />

            <Suspense fallback={<SkeletonProductActions />}>
              <ProductActionsWrapper product={product} region={region} countryCode={countryCode} />
            </Suspense>

            {/* A consultation button for project buyers. Made to order,
                delivery time and cost sit under the price in the buy box. */}
            <Suspense fallback={null}>
              <ProductDeliveryInfo productTitle={product.title} />
            </Suspense>

            <ProductTabs product={product} locale={locale} />

            <ProductOnboardingCta />
          </div>
        </div>
      </ProductSelectionProvider>
      {/* <div className="content-container my-16 small:my-32">
        <ProductInfoBlocks product={product} locale={locale} />
      </div> */}
      <Features
        categoryName={product.categories?.[0]?.name}
        categoryDescription={product.categories?.[0]?.description}
      />
      <div
        className="content-container py-12"
        data-testid="related-products-container"
      >
        <Suspense fallback={<SkeletonRelatedProducts />}>
          <RelatedProducts product={product} countryCode={countryCode} />
        </Suspense>
      </div>
    </>
  )
}

export default ProductTemplate
