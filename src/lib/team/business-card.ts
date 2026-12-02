/**
 * Digital business cards for the team.
 *
 * Each person has one public page, `/team/<slug>`, written in German, and a
 * contact file visitors can save to their phone, `/team/<slug>.vcf`. The page,
 * the contact file and the tests all read the same record, so the number a
 * visitor sees is always the number that gets saved.
 *
 * A card comes from one of two places: the two written down below (Martin's and
 * Christoph's, whose printed codes came before the admin could make cards), or
 * the shop admin, where the owner switches a rep's card on. `cardFromRep` turns
 * what the backend sends for that into the same record, so everything else
 * treats the two alike. The contact file is `/team/<slug>.vcf` for every card.
 *
 * Pure functions only: nothing here touches the request, the backend or React.
 */

export type BusinessCard = {
  /** The address segment: `/team/<slug>` is the page, `/team/<slug>.vcf` the contact file. */
  slug: string
  firstName: string
  /** Empty for a name of one word. */
  lastName: string
  organisation: string
  /**
   * The job title, the line above the name, e.g. "Sales Director": an admin
   * card's title. Optional: without one the card shows Persönliche Beratung
   * there (`cardEyebrow`), and the contact file and the description name only
   * the place.
   */
  role?: string
  /** Where the person is based, from the specific to the general: `["Tirol", "Österreich"]`. Empty when no region was given. */
  place: readonly string[]
  /** The direct line in international format, no spaces: `+436648241498`. Left out when there is no number a visitor could dial. */
  phone?: string
  /** The same number as people read it. Present exactly when `phone` is. */
  phoneDisplay?: string
  email: string
  /** Whether the page offers WhatsApp next to the call button. It needs a `phone` as well. */
  whatsapp: boolean
}

export const MARTIN_WOLF: BusinessCard = {
  slug: "martin-wolf",
  firstName: "Martin",
  lastName: "Wolf",
  organisation: "InfinYtree",
  // role: "Sales Director",
  place: ["Tirol", "Österreich"],
  phone: "+436648241498",
  phoneDisplay: "+43 664 8241498",
  email: "martin@infinytree.com",
  whatsapp: true,
}

export const CHRISTOPH_THOMANN: BusinessCard = {
  slug: "christoph-thomann",
  firstName: "Christoph",
  lastName: "Thomann",
  organisation: "InfinYtree",
  place: ["Österreich"],
  phone: "+436643079229",
  phoneDisplay: "+43 664 3079229",
  email: "christoph@infinytree.com",
  whatsapp: true,
}

const ORGANISATION = "InfinYtree"

/**
 * What the backend's public card route holds for a rep, and nothing else:
 * `GET /sales-cards/:slug` in the sales commission plugin.
 */
export type TeamCardPayload = {
  name: string
  email: string
  phone: string | null
  /** The line above the name, the rep's title; null when none is set, and missing from a backend before plugin 0.5.0 */
  title?: string | null
  region: string | null
  whatsapp: boolean
}

/** Runs of whitespace (line breaks included) become one space; the ends are trimmed. */
const collapse = (value: string) => value.replace(/\s+/g, " ").trim()

/**
 * A region as the places it names, the specific one first: `Tirol, Österreich`
 * is `["Tirol", "Österreich"]`, none for no region. The card shows them joined
 * by dots and the team page lists them the same way.
 */
export const regionPlaces = (region: string | null | undefined): string[] =>
  (region ?? "").split(",").map(collapse).filter(Boolean)

/**
 * The number as `+` and digits, or undefined when it isn't an international
 * one (or there is none). Spaces, round brackets and dashes, typographic ones
 * included, are ignored and a leading `00` reads as `+`; after that it must be
 * `+` and 8 to 15 digits, so `0664 8241498` is refused: a visitor abroad
 * couldn't dial it, and a WhatsApp link built from it would be wrong. This is
 * the rule of the plugin's `normalizeCardPhone` (it checks the number when a
 * card is switched on); keep the two in step. It can't tell a right number
 * from a wrong one of the right length.
 */
export const normalizePhone = (
  value: string | null | undefined
): string | undefined => {
  if (typeof value !== "string") {
    return undefined
  }
  let phone = value.replace(/[\s()\-‐-―]/g, "")
  if (phone.startsWith("00")) {
    phone = `+${phone.slice(2)}`
  }

  return /^\+\d{8,15}$/.test(phone) ? phone : undefined
}

/**
 * The card of a rep the admin has switched on. The name splits at its last
 * space (`Anna Maria Müller` is Anna Maria, Müller; one word is all first
 * name), the region at its commas into places, and the title, tidied, is the
 * card's role. A number that isn't international is left out together with
 * the buttons built from it: the owner can edit a rep's phone after the card
 * went live, and a broken `tel:` link is worse than no link.
 */
export function cardFromRep(
  slug: string,
  payload: TeamCardPayload
): BusinessCard {
  const name = collapse(payload.name)
  const lastSpace = name.lastIndexOf(" ")
  const phone = normalizePhone(payload.phone)
  const role = collapse(payload.title ?? "")

  return {
    slug,
    firstName: lastSpace === -1 ? name : name.slice(0, lastSpace),
    lastName: lastSpace === -1 ? "" : name.slice(lastSpace + 1),
    organisation: ORGANISATION,
    // Left out, not set to undefined: a card without a title is the card it was before titles
    ...(role ? { role } : {}),
    place: regionPlaces(payload.region),
    // Left out, not set to undefined: a card without a phone has no such key
    ...(phone ? { phone, phoneDisplay: collapse(payload.phone ?? "") } : {}),
    email: payload.email.trim(),
    whatsapp: payload.whatsapp,
  }
}

export const fullName = (card: BusinessCard) =>
  [card.firstName, card.lastName].filter(Boolean).join(" ")

/**
 * The line above the name on a card without a title: what every card showed
 * before titles could be set in the admin. The plugin's admin box names it
 * too (as the placeholder of the Title field); keep the two in step.
 */
export const DEFAULT_CARD_TITLE = "Persönliche Beratung"

/** The line above the name: the card's title (its role), or Persönliche Beratung for a card without one. */
export const cardEyebrow = (card: BusinessCard) =>
  card.role || DEFAULT_CARD_TITLE

/**
 * The title line saved to the phone: `Sales Director – Tirol, Österreich`, or
 * just `Tirol, Österreich` for a card without a role, as the page shows it.
 * Empty for a card with neither.
 */
export const cardTitle = (card: BusinessCard) =>
  [card.role, card.place.join(", ")].filter(Boolean).join(" – ")

/**
 * The page's description for search results and link previews, in German. It
 * names only what the page offers: no "anrufen" without a number to call, no
 * brackets without a place.
 */
export const cardDescription = (card: BusinessCard) => {
  const place = card.place[0]
  const who = card.role
    ? `${fullName(card)}, ${card.role}${place ? ` ${place}` : ""} bei ${card.organisation}`
    : `${fullName(card)} bei ${card.organisation}${place ? ` (${place})` : ""}`
  const actions = card.phone
    ? "anrufen, eine E-Mail schreiben oder den Kontakt speichern"
    : "eine E-Mail schreiben oder den Kontakt speichern"

  return `Digitale Visitenkarte von ${who}: ${actions}.`
}

export const pagePath = (card: BusinessCard) => `/team/${card.slug}`

export const vcardPath = (card: BusinessCard) => `${pagePath(card)}.vcf`

/** A name part as plain ASCII for a file name: accents dropped, anything else odd an underscore. */
const asciiPart = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^A-Za-z0-9._-]/g, "_")

/**
 * The name the saved file gets: `Martin_Wolf_InfinYtree.vcf`. Only letters,
 * digits, `.`, `_` and `-`, so a name with quotes or line breaks can't break
 * the `Content-Disposition` header it goes into; an empty part (a one-word
 * name has no last name) is skipped.
 */
export const vcardFileName = (card: BusinessCard) =>
  `${[card.firstName, card.lastName, card.organisation]
    .map(asciiPart)
    .filter(Boolean)
    .join("_")}.vcf`

/** The call link, or null for a card without a phone. */
export const telHref = (card: BusinessCard): string | null =>
  card.phone ? `tel:${card.phone}` : null

export const mailtoHref = (card: BusinessCard) => `mailto:${card.email}`

/**
 * The WhatsApp link, or null for a card without a phone or one whose owner
 * switched WhatsApp off. WhatsApp wants the number as digits only, without the `+`.
 */
export const whatsappHref = (card: BusinessCard): string | null =>
  card.phone && card.whatsapp
    ? `https://wa.me/${card.phone.replace(/\D/g, "")}`
    : null

/**
 * A vCard text value: backslash, semicolon, comma and line breaks must be
 * escaped, or "Tirol, Österreich" reads as two values (RFC 2426, section 4).
 */
export const escapeVCardText = (value: string) =>
  value
    .replace(/\\/g, "\\\\")
    .replace(/;/g, "\\;")
    .replace(/,/g, "\\,")
    .replace(/\r?\n/g, "\\n")

/**
 * The card as a vCard 3.0 file, the version every phone's contacts app reads.
 * Lines end in CRLF, the last one included, as the format requires.
 * `siteUrl` is the shop's canonical address without a trailing slash. A card
 * with no title (no role, no region) has no `TITLE` line and one without a
 * phone has no `TEL` line.
 */
export function buildVCard(card: BusinessCard, siteUrl: string): string {
  const title = cardTitle(card)
  const lines = [
    "BEGIN:VCARD",
    "VERSION:3.0",
    `N:${escapeVCardText(card.lastName)};${escapeVCardText(card.firstName)};;;`,
    `FN:${escapeVCardText(fullName(card))}`,
    `ORG:${escapeVCardText(card.organisation)}`,
    ...(title ? [`TITLE:${escapeVCardText(title)}`] : []),
    ...(card.phone ? [`TEL;TYPE=WORK,CELL:${card.phone}`] : []),
    `EMAIL;TYPE=WORK:${card.email}`,
    `URL:${siteUrl}/`,
    "END:VCARD",
  ]

  return `${lines.join("\r\n")}\r\n`
}
