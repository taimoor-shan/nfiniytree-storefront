import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { cache } from "react"

import { retrieveTeamCard } from "@lib/data/team-card"
import { NOINDEX_METADATA, SITE_NAME, getSiteUrl } from "@lib/util/seo"
import BusinessCardTemplate from "@modules/team/templates/business-card"
import { cardMetadata } from "@modules/team/templates/business-card/metadata"
import TeamNotice from "@modules/team/templates/notice"

/**
 * `/team/<address>`: the digital business card of a sales rep whose card the
 * shop admin has switched on. Like the two cards written in code, it sits
 * outside the markets, is always German and `noindex` (`serveTeamCard` in
 * `src/proxy.ts` serves it); a fixed route such as `/team/martin-wolf` wins
 * over this one, so a printed code never changes address.
 *
 * Everything on the page comes from the backend at the visit, never from a
 * cache: a card the owner switches off must be gone at the next scan.
 */

type Props = { params: Promise<{ slug: string }> }

// Opts out of the full-route cache whatever the lookup does, so a card that was
// switched off can never be served from a page rendered earlier.
export const dynamic = "force-dynamic"

// The page and its metadata both need the card. The lookup carries a time limit,
// which keeps Next from sharing the request itself, so it is shared here: one
// question per visit, and both halves of the page agree on the answer.
const lookupCard = cache((slug: string) => retrieveTeamCard(slug))

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const lookup = await lookupCard((await params).slug)

  if (lookup.status === "none") {
    notFound()
  }
  if (lookup.status === "unavailable") {
    return { title: `Visitenkarte | ${SITE_NAME}`, ...NOINDEX_METADATA }
  }

  return cardMetadata(lookup.card)
}

export default async function TeamCardPage({ params }: Props) {
  // An address that can't be one is "none" without a request to the backend
  const lookup = await lookupCard((await params).slug)

  if (lookup.status === "none") {
    notFound()
  }
  if (lookup.status === "unavailable") {
    return (
      <TeamNotice title="Visitenkarte vorübergehend nicht erreichbar">
        <p>Bitte versuchen Sie es in einem Moment noch einmal.</p>
      </TeamNotice>
    )
  }

  return <BusinessCardTemplate card={lookup.card} siteUrl={getSiteUrl()} />
}
