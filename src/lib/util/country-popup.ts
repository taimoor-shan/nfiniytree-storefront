/**
 * Whether the first-visit country popup should open.
 *
 * Every first visit used to get it, on top of the cookie banner, even a
 * visitor from Google who landed on `/de-at/...` from Austria: two walls in
 * front of a product page whose URL had already chosen the market. It now
 * opens only when there is something to choose: where Cloudflare says the
 * visitor is (`CF-IPCountry`) is not the market they landed on, or is not
 * known. A visitor whose country is on request (Switzerland on `/de-de`) still
 * gets it, because that is how they find "Delivery on request".
 */
export function shouldOpenCountryPopup(args: {
  /** The URL's country, e.g. `at` */
  market: string | null | undefined
  /** Cloudflare's guess of the visitor's country, ISO-2 */
  geo: string | null | undefined
  /** A country on request chosen before (`delivery-country`) */
  chosen?: string | null
}): boolean {
  if (args.chosen) return false
  const market = args.market?.toLowerCase()
  const geo = args.geo?.toLowerCase()
  if (!market || !geo || !/^[a-z]{2}$/.test(geo)) return true
  // Cloudflare's codes for "unknown" and "Tor"
  if (geo === "xx" || geo === "t1") return true
  return geo !== market
}
