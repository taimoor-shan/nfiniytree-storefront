import { notFound } from "next/navigation"
import { getMarketPrefix } from "@lib/data/market"
import { MarketPrefixProvider } from "@lib/context/market-context"
import { isCountryCode } from "@lib/util/country-code"

/**
 * Hands the URL's market prefix (`en-hu`) to client components, so their
 * links stay in the language the page is shown in. See `src/lib/i18n/market.ts`.
 */
export default async function MarketLayout(props: {
  children: React.ReactNode
  params: Promise<{ countryCode: string }>
}) {
  const { countryCode } = await props.params

  // The proxy passes any path with a file extension through untouched, so an
  // address no file answers (`/wp-login.php`, `/ads.txt`) arrives here as a
  // "country". Without this it showed the home page with a 200.
  if (!isCountryCode(countryCode)) notFound()

  const prefix = await getMarketPrefix(countryCode)

  return <MarketPrefixProvider prefix={prefix}>{props.children}</MarketPrefixProvider>
}
