import {
  cardFromRep,
  type BusinessCard,
  type TeamCardPayload,
} from "../team/business-card"
import { normalizeCardSlug } from "../team/card-path"
import { MISROUTED_HINT, serverBackendUrl } from "../util/backend-url"

/**
 * The two questions the team pages ask the sales commission plugin: the card
 * behind an address, and the list of every card that is switched on. Both
 * routes are public and always answer 200, with `{ card: null }` for an
 * address nobody has, so "no such card" and "the backend could not be asked"
 * stay apart: the first is a 404, the second a notice that asks the visitor to
 * try again. Server code only (the plugin's paths are not routed on the public
 * address, see `serverBackendUrl`); not marked `server-only` so tests can run it.
 *
 * Nothing is cached. A card the owner switches off must be gone at the next
 * visit, and Next's data cache would keep any 200 answer, which is every one.
 */

/** What asking for one card came to */
export type TeamCardLookup =
  | { status: "found"; card: BusinessCard }
  /** The backend answered that no card is public at this address */
  | { status: "none" }
  /** The backend could not be asked, or answered something unreadable */
  | { status: "unavailable" }

/** What the team page lists for each card: just enough to find and open it */
export type TeamListItem = {
  slug: string
  name: string
  region: string | null
}

export type TeamListLookup =
  | { status: "ok"; cards: TeamListItem[] }
  | { status: "unavailable" }

type Options = { fetcher?: typeof fetch; baseUrl?: string; timeoutMs?: number }

const FAILED = Symbol("failed")

/** One line for the log, never a stack. A reply that isn't JSON or a 404 means the wrong address. */
const fail = (what: string, detail: string, misrouted = false) =>
  console.error(
    `[team-card] ${what} failed: ${detail}${misrouted ? `. ${MISROUTED_HINT}` : ""}`
  )

/** The answer's JSON, or FAILED (already logged) when there is none to read. */
async function ask(
  path: string,
  what: string,
  {
    fetcher = fetch,
    baseUrl = serverBackendUrl(),
    timeoutMs = 2500,
  }: Options
): Promise<unknown> {
  try {
    const response = await fetcher(`${baseUrl}${path}`, {
      cache: "no-store",
      signal: AbortSignal.timeout(timeoutMs),
    })

    if (!response.ok) {
      // The plugin never answers an error for a missing card, so a 404 is a
      // backend without these routes or a request that never reached it
      fail(what, `answered ${response.status}`, response.status === 404)
      return FAILED
    }

    return await response.json()
  } catch (error) {
    fail(
      what,
      error instanceof Error ? error.message : "unknown error",
      error instanceof SyntaxError
    )
    return FAILED
  }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value)

const isText = (value: unknown): value is string =>
  typeof value === "string" && value.trim() !== ""

const isTextOrNull = (value: unknown): value is string | null =>
  value === null || typeof value === "string"

/**
 * The fields of a card, checked one by one: whatever else the answer holds is
 * dropped. The title may be missing, since a backend before plugin 0.5.0 sends
 * none; one that is there must be text or null like the others.
 */
const readCard = (value: unknown): TeamCardPayload | null => {
  if (!isRecord(value)) {
    return null
  }
  const { name, email, phone, title, region, whatsapp } = value

  return isText(name) &&
    isText(email) &&
    isTextOrNull(phone) &&
    (title === undefined || isTextOrNull(title)) &&
    isTextOrNull(region) &&
    typeof whatsapp === "boolean"
    ? { name, email, phone, title: title ?? null, region, whatsapp }
    : null
}

const readListItem = (value: unknown): TeamListItem | null => {
  if (!isRecord(value)) {
    return null
  }
  const { slug, name, region } = value
  const address = typeof slug === "string" ? normalizeCardSlug(slug) : null

  return address && isText(name) && isTextOrNull(region)
    ? { slug: address, name, region }
    : null
}

/**
 * The card behind `/team/<address>`. An address that can't be one is `none`
 * without a request; otherwise the plugin is asked (`GET /sales-cards/:slug`)
 * in lower case, whatever the visitor typed.
 */
export const retrieveTeamCard = async (
  rawSlug: string,
  options: Options = {}
): Promise<TeamCardLookup> => {
  const slug = normalizeCardSlug(rawSlug)
  if (!slug) {
    return { status: "none" }
  }
  const what = `card ${slug}`

  const body = await ask(`/sales-cards/${encodeURIComponent(slug)}`, what, options)
  if (body === FAILED) {
    return { status: "unavailable" }
  }

  const answer = isRecord(body) ? body.card : undefined
  if (answer === null) {
    return { status: "none" }
  }
  const payload = readCard(answer)
  if (!payload) {
    fail(what, "the answer is not a card")
    return { status: "unavailable" }
  }

  return { status: "found", card: cardFromRep(slug, payload) }
}

/** Every card that is switched on, for `/team` (`GET /sales-cards`), in the order the plugin sends: by name. */
export const retrieveTeamCards = async (
  options: Options = {}
): Promise<TeamListLookup> => {
  const what = "card list"

  const body = await ask("/sales-cards", what, options)
  if (body === FAILED) {
    return { status: "unavailable" }
  }

  const entries = isRecord(body) ? body.cards : undefined
  if (!Array.isArray(entries)) {
    fail(what, "the answer is not a list")
    return { status: "unavailable" }
  }

  const cards: TeamListItem[] = []
  for (const entry of entries) {
    const item = readListItem(entry)
    if (!item) {
      fail(what, "an entry of the list is not a card")
      return { status: "unavailable" }
    }
    cards.push(item)
  }

  return { status: "ok", cards }
}
