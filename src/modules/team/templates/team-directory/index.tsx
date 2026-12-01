import type { TeamListItem } from "@lib/data/team-card"
import { regionPlaces } from "@lib/team/business-card"

import TeamBadge from "../badge"
import { cardFrame, contactRow, eyebrow, pageShell } from "../styles"

type Props = {
  /** Every card that is switched on, in the order to show them. */
  cards: TeamListItem[]
}

/**
 * `/team`: the cards that are switched on, one row each, in the business card's
 * own shell and frame so the two read as one family. A row is the person's name
 * and, when there is one, their region, written as on their card.
 */
export default function TeamDirectory({ cards }: Props) {
  return (
    <main id="main" className={pageShell}>
      <article className={cardFrame}>
        <TeamBadge />

        <h1 className={eyebrow}>Unser Team</h1>

        <hr className="mx-auto my-6 h-px w-14 border-0 bg-hairline-strong" />

        <ul className="grid">
          {cards.map((card) => {
            const places = regionPlaces(card.region).join(" · ")

            return (
              <li key={card.slug}>
                {/* A plain link, not next/link: a card is a page outside the markets that asks the backend at every visit, so nothing is fetched ahead of a click. */}
                <a href={`/team/${card.slug}`} className={contactRow}>
                  <span className="block text-base">{card.name}</span>
                  {places && (
                    <span className={`${eyebrow} block`}>{places}</span>
                  )}
                </a>
              </li>
            )
          })}
        </ul>
      </article>
    </main>
  )
}
