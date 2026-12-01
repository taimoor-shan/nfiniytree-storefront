import { retrieveTeamCard } from "@lib/data/team-card"
import { buildVCard, vcardFileName } from "@lib/team/business-card"
import { getSiteUrl } from "@lib/util/seo"

/**
 * `/team/<address>.vcf`: the contact file behind "Kontakt speichern" of a card
 * made in the admin. A folder can't be named `[slug].vcf`, so `next.config.js`
 * rewrites that address to this route, `/team/<address>/contact.vcf`; the two
 * printed codes' files (`martin-wolf.vcf`, `christoph-thomann.vcf`) are routes
 * of their own and win over the rewrite.
 *
 * Served inline as `text/vcard`, like theirs: an iPhone opens its "new
 * contact" sheet straight away, Android and desktop browsers download the file.
 * The card is read from the backend at every request and nothing is cached, so
 * a card the owner switches off is gone at once.
 */

type Context = { params: Promise<{ slug: string }> }

const TEXT = "text/plain; charset=utf-8"

export async function GET(_request: Request, { params }: Context) {
  const { slug } = await params
  // An address that can't be one is "none" without a request to the backend
  const lookup = await retrieveTeamCard(slug)

  if (lookup.status === "none") {
    return new Response("Nicht gefunden", {
      status: 404,
      headers: { "Content-Type": TEXT, "Cache-Control": "no-store" },
    })
  }

  if (lookup.status === "unavailable") {
    // Not a 404: the card may well exist, the backend just can't say right now
    return new Response(
      "Vorübergehend nicht erreichbar. Bitte in einem Moment noch einmal versuchen.",
      {
        status: 503,
        headers: {
          "Content-Type": TEXT,
          "Cache-Control": "no-store",
          "Retry-After": "30",
        },
      }
    )
  }

  return new Response(buildVCard(lookup.card, getSiteUrl()), {
    headers: {
      "Content-Type": "text/vcard; charset=utf-8",
      "Content-Disposition": `inline; filename="${vcardFileName(lookup.card)}"`,
      "Cache-Control": "no-store",
    },
  })
}
