import type { Metadata } from "next"

import {
  cardDescription,
  fullName,
  pagePath,
  type BusinessCard,
} from "@lib/team/business-card"
import { NOINDEX_METADATA, SITE_NAME } from "@lib/util/seo"

import badge from "./infinytree-badge.jpg"

// Setting `openGraph` on a page replaces the shop-wide share image, so the team
// pages name their own: the round logo, a square that sits well in a chat preview.
const shareImage = {
  url: badge.src,
  width: badge.width,
  height: badge.height,
  alt: "InfinYtree Logo",
}

/**
 * The head of a team page: title, description, canonical address and the
 * preview a chat app shows when the link is shared. Every team page gets the
 * same treatment, so it is written once here.
 */
function teamPageMetadata({
  title,
  description,
  path,
}: {
  title: string
  description: string
  path: string
}): Metadata {
  return {
    title,
    description,
    alternates: { canonical: path },
    // A team page is reached by its QR code or a shared link, not from search
    // results, and a card carries a direct mobile number: `noindex` keeps them
    // out of the index. Remove this line to let search engines list them.
    ...NOINDEX_METADATA,
    openGraph: {
      type: "website",
      siteName: SITE_NAME,
      locale: "de_AT",
      title,
      description,
      url: path,
      images: [shareImage],
    },
    twitter: {
      card: "summary",
      title,
      description,
      images: [shareImage],
    },
  }
}

/** The head of a card's page, called from the card's `page.tsx`. */
export function cardMetadata(card: BusinessCard): Metadata {
  return teamPageMetadata({
    title: `${fullName(card)} | ${card.organisation}`,
    description: cardDescription(card),
    path: pagePath(card),
  })
}

/** The head of `/team`, the page that lists the cards. */
export function teamIndexMetadata(): Metadata {
  return teamPageMetadata({
    title: `Unser Team | ${SITE_NAME}`,
    description:
      "Die digitalen Visitenkarten des InfinYtree-Teams: anrufen, eine E-Mail schreiben oder den Kontakt speichern.",
    path: "/team",
  })
}
