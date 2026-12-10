"use client"

import Image from "next/image"
import { useTranslation } from "@lib/i18n/client"
import { normalizeImageUrl } from "@lib/util/image-url"
import type { HomePartner } from "@lib/util/home-partners"

/**
 * "Our partners": places where InfinYtree trees already stand, so a visitor
 * sees the products in real rooms. The list is edited in the admin (Settings →
 * Store → Homepage partners) and read from the store's metadata by
 * `getHomePartners()`.
 *
 * Below 640 px the cards are a sideways strip with scroll snapping (the next
 * card peeks in, so it reads as swipeable); from 640 px a grid, up to four
 * across. Every picture is lazy (`next/image` default) and sized for its slot,
 * so the band costs nothing until it is scrolled to.
 */
export default function HomePartners({
  partners,
}: {
  partners: HomePartner[]
}) {
  const { t } = useTranslation()

  return (
    <section
      aria-labelledby="home-partners-title"
      className="content-container pb-12 small:pb-24"
    >
      <div className="mb-8 flex flex-col items-center gap-y-3 text-center">
        <p className="text-xs font-medium uppercase tracking-[0.18em] text-primary-text">
          {t("homePartners.eyebrow")}
        </p>
        <h2
          id="home-partners-title"
          className="font-display text-2xl text-ink sm:text-3xl"
        >
          {t("homePartners.title")}
        </h2>
        <p className="max-w-2xl text-base text-body">
          {t("homePartners.subtitle")}
        </p>
      </div>

      <ul className="-mx-6 flex snap-x snap-mandatory gap-4 overflow-x-auto px-6 pb-2 [scrollbar-width:none] sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-6 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4 [&::-webkit-scrollbar]:hidden">
        {partners.map((partner, index) => (
          <li
            key={`${partner.name}-${index}`}
            className="w-[78%] shrink-0 snap-start sm:w-auto"
          >
            <PartnerCard partner={partner} 
              visitLabel={t("homePartners.visit").replace("{name}", () => partner.name)}
            />
          </li>
        ))}
      </ul>
    </section>
  )
}

function PartnerCard({
  partner,
  visitLabel,
}: {
  partner: HomePartner
  visitLabel: string
}) {
  const photo = partner.photo ? normalizeImageUrl(partner.photo) : undefined
  const logo = partner.logo ? normalizeImageUrl(partner.logo) : undefined
  // Uploads are same-origin `/static/…` paths and go through the optimizer; a
  // picture linked from another site is not in `remotePatterns`, so it is
  // loaded as it is instead of failing.
  const isRemote = (src?: string) => !!src && !src.startsWith("/")

  const body = (
    <>
      <div className="relative aspect-[4/3] overflow-hidden rounded-lg bg-surface-card">
        {photo ? (
          <Image
            src={photo}
            alt={partner.place ? `${partner.name}, ${partner.place}` : partner.name}
            fill
            unoptimized={isRemote(photo)}
            sizes="(min-width: 1024px) 25vw, (min-width: 640px) 50vw, 78vw"
            className="object-cover transition-transform duration-500 ease-out motion-reduce:transition-none group-hover:scale-[1.03]"
          />
        ) : null}
        {logo ? (
          <div
            className={
              photo
                ? "absolute bottom-3 left-3 flex h-12 max-w-[60%] items-center rounded-md bg-white/95 px-3 shadow-sm"
                : "absolute inset-0 flex items-center justify-center p-8"
            }
          >
            <Image
              src={logo}
              alt={photo ? "" : partner.name}
              width={photo ? 160 : 320}
              height={photo ? 48 : 160}
              unoptimized={isRemote(logo)}
              className={
                photo
                  ? "h-8 w-auto max-w-full object-contain"
                  : "h-auto max-h-full w-auto max-w-full object-contain"
              }
            />
          </div>
        ) : null}
      </div>
      <div className="mt-3">
        <p className="text-base font-medium text-ink">{partner.name}</p>
        {partner.place ? (
          <p className="text-sm text-muted">{partner.place}</p>
        ) : null}
      </div>
    </>
  )

  if (!partner.url) {
    return <div className="group">{body}</div>
  }

  return (
    <a
      href={partner.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={visitLabel}
      className="group block rounded-lg focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-primary"
    >
      {body}
    </a>
  )
}
