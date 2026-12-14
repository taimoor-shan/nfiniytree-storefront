/**
 * The partners band on the home page: places where InfinYtree trees stand
 * (hotels, restaurants, showrooms, exhibitions), shown so visitors see the
 * products in real rooms.
 *
 * The store keeps it in its metadata (admin → Settings → Store → "Homepage
 * partners"; `src/admin/lib/home-partners.ts` in the backend writes the same
 * keys), which `GET /store/site` returns with the store:
 *   home_partners         a JSON list (saved as text) of
 *                         `{ name, place?, photo?, logo?, url? }`
 *   home_partners_hidden  "true" keeps the band off and the list saved
 *
 * A partner needs a name and a picture (a photo of the place, or its logo).
 * No partner, or hidden, means no band at all, so the storefront and the admin
 * can be deployed in either order.
 */

/** The metadata keys. Keep in step with the backend's `src/admin/lib/home-partners.ts`. */
export const PARTNER_KEYS = {
  list: "home_partners",
  hidden: "home_partners_hidden",
} as const

/** More than this is a mistake, not a band: the rest is left out. */
export const MAX_PARTNERS = 24

export type HomePartner = {
  name: string
  /** City or kind of place, shown under the name. */
  place?: string
  /** A photo of the trees in the partner's space. */
  photo?: string
  /** The partner's logo. Shown over the photo, or alone when there is none. */
  logo?: string
  /** The partner's website, opened in a new tab. */
  url?: string
}

type StoreMetadata = Record<string, unknown> | null | undefined

/** Web address or a path on the shop's own origin; the rule of `home-banner.ts`. */
const asMediaUrl = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined
  const url = value.trim()
  return /^(https?:\/\/\S|\/(?!\/)\S)/i.test(url) ? url : undefined
}

/** Only a web page: a link never runs `javascript:` or leaves for `mailto:`. */
const asWebsite = (value: unknown): string | undefined => {
  if (typeof value !== "string") return undefined
  const url = value.trim()
  return /^https?:\/\/[^\s/]+\.[^\s]*$/i.test(url) ? url : undefined
}

const asText = (value: unknown, max: number): string | undefined => {
  if (typeof value !== "string") return undefined
  const text = value.replace(/\s+/g, " ").trim()
  return text ? text.slice(0, max) : undefined
}

const isOn = (value: unknown): boolean =>
  value === true ||
  (typeof value === "string" && /^(true|1|yes|on)$/i.test(value.trim()))

/** The list as stored: JSON text (what the admin saves) or an array already. */
const asList = (value: unknown): unknown[] => {
  if (Array.isArray(value)) return value
  if (typeof value !== "string" || !value.trim()) return []
  try {
    const parsed = JSON.parse(value)
    return Array.isArray(parsed) ? parsed : []
  } catch {
    return []
  }
}

const asPartner = (value: unknown): HomePartner | null => {
  if (!value || typeof value !== "object") return null
  const entry = value as Record<string, unknown>

  const name = asText(entry.name, 80)
  const photo = asMediaUrl(entry.photo)
  const logo = asMediaUrl(entry.logo)
  if (!name || (!photo && !logo)) return null

  const place = asText(entry.place, 80)
  const url = asWebsite(entry.url)

  return {
    name,
    ...(place ? { place } : {}),
    ...(photo ? { photo } : {}),
    ...(logo ? { logo } : {}),
    ...(url ? { url } : {}),
  }
}

/** The partners the store's metadata lists, or null when there is nothing to show. */
export function getHomePartners(metadata: StoreMetadata): HomePartner[] | null {
  if (isOn(metadata?.[PARTNER_KEYS.hidden])) return null

  const partners = asList(metadata?.[PARTNER_KEYS.list])
    .map(asPartner)
    .filter((partner): partner is HomePartner => partner !== null)
    .slice(0, MAX_PARTNERS)

  return partners.length ? partners : null
}
