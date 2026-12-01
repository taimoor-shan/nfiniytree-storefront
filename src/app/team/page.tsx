import { retrieveTeamCards } from "@lib/data/team-card"
import { teamIndexMetadata } from "@modules/team/templates/business-card/metadata"
import TeamDirectory from "@modules/team/templates/team-directory"
import TeamNotice from "@modules/team/templates/notice"

/**
 * `/team`: the digital business cards of everyone whose card the shop admin has
 * switched on, each linking to its own page. Like the cards it sits outside the
 * markets, is always German and `noindex` (`serveTeamCard` in `src/proxy.ts`).
 *
 * The list is read from the backend at the visit, never from a cache: a card the
 * owner switches off must be gone from it at once.
 */

export const metadata = teamIndexMetadata()

// Opts out of the full-route cache whatever the lookup does, so a card that was
// switched off can never be listed from a page rendered earlier.
export const dynamic = "force-dynamic"

export default async function TeamPage() {
  const lookup = await retrieveTeamCards()

  if (lookup.status === "unavailable") {
    return (
      <TeamNotice title="Visitenkarten vorübergehend nicht erreichbar">
        <p>Bitte versuchen Sie es in einem Moment noch einmal.</p>
      </TeamNotice>
    )
  }

  if (lookup.cards.length === 0) {
    return (
      <TeamNotice title="Noch keine Visitenkarten">
        <p>Sobald Visitenkarten freigeschaltet sind, erscheinen sie hier.</p>
      </TeamNotice>
    )
  }

  return <TeamDirectory cards={lookup.cards} />
}
