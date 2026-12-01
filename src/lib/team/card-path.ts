/**
 * Where the team's business cards live, and how the proxy treats them.
 *
 * `/team/<name>` is a card, the page behind a QR code, and `/team` lists every
 * card that is switched on. Cards are printed as QR codes, so an address never
 * moves: the cards and the list sit outside the markets (no `/at/team/...`
 * twin, no redirect) and are always German. See `serveTeamCard` in
 * `src/proxy.ts`. Which cards exist is not decided here (two are written in
 * code, the rest come from the shop admin through the backend), so the proxy
 * serves any `/team/<name>` and the page itself says "not found" for an unknown
 * one.
 *
 * Pure functions only, and no imports: the proxy loads this file.
 */

/**
 * The language the cards are written in. Austria's German dictionary also
 * drives `<html lang>` and the cookie banner on these pages.
 */
export const TEAM_CARD_LOCALE = "de-AT"

/**
 * `/team/<name>`, with or without a trailing slash. Any name: the cards made in
 * the admin have names the proxy can't know. A path with a file extension, like
 * the contact file `/team/martin-wolf.vcf`, is not a card page (the proxy lets
 * those through before it gets here).
 */
export const isTeamCardPath = (pathname: string): boolean =>
  /^\/team\/[^/.]+\/?$/.test(pathname)

/**
 * `/team` or `/team/`: the page that lists the cards. The proxy serves it the
 * way it serves a card, but it is not one (`isTeamCardPath` is false for it).
 */
export const isTeamIndexPath = (pathname: string): boolean =>
  /^\/team\/?$/.test(pathname)

/**
 * The address of a card in what a visitor typed: trimmed and lower case, or
 * null when it can't be one, so such a request is a 404 without asking the
 * backend. Lower case letters, digits and single hyphens, 3 to 60 characters:
 * the rule of the sales commission plugin's `normalizeCardSlug`, which holds
 * the addresses (keep the two in step). This file has no imports because the
 * proxy loads it.
 */
export const normalizeCardSlug = (raw: string): string | null => {
  const slug = raw.trim().toLowerCase()

  return slug.length >= 3 &&
    slug.length <= 60 &&
    /^[a-z0-9]+(-[a-z0-9]+)*$/.test(slug)
    ? slug
    : null
}
