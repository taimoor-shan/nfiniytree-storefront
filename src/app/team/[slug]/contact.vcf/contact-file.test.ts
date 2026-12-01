/**
 * The contact file of a card made in the admin: `/team/<address>.vcf`, which
 * `next.config.js` rewrites to `/team/<address>/contact.vcf`, this route. It
 * runs the route's own `GET` against a stand-in for the backend.
 *
 * Run:  npx tsx "src/app/team/[slug]/contact.vcf/contact-file.test.ts"
 *
 * Covers:
 *  1. A card that is switched on: its vCard, in the headers the two printed
 *     codes' files use, asked for in lower case, never cached
 *  2. No such card, and an address that can't be one: 404 (the latter without
 *     asking the backend)
 *  3. The backend can't be asked or answers badly: 503 "try again", never a vCard
 */

import { buildVCard, cardFromRep, vcardFileName } from "@lib/team/business-card"
import { getSiteUrl } from "@lib/util/seo"

import { GET } from "./route"

// ---------------------------------------------------------------------------
// Tiny test harness (no framework dependency)
// ---------------------------------------------------------------------------

let passed = 0
let failed = 0

function assert(condition: boolean, label: string) {
  if (condition) {
    passed++
    console.log(`  ✓ ${label}`)
  } else {
    failed++
    console.error(`  ✗ ${label}`)
  }
}

const equal = (actual: unknown, expected: unknown, label: string) => {
  const ok = JSON.stringify(actual) === JSON.stringify(expected)
  assert(ok, label)
  if (!ok) {
    console.error(`      expected: ${JSON.stringify(expected)}`)
    console.error(`      actual:   ${JSON.stringify(actual)}`)
  }
}

// ---------------------------------------------------------------------------
// A stand-in for the backend, and a way to ask the route
// ---------------------------------------------------------------------------

process.env.MEDUSA_BACKEND_URL = "http://backend.test"

/** What the route asked the backend, in order. */
const asked: string[] = []

const backend = (respond: (url: string) => Response | Promise<Response>) => {
  asked.length = 0
  globalThis.fetch = (async (input: unknown) => {
    asked.push(String(input))
    return respond(String(input))
  }) as typeof fetch
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })

/** `GET /team/<slug>.vcf`, the way Next calls the route after the rewrite. */
const ask = (slug: string) =>
  GET(new Request(`http://shop.test/team/${slug}/contact.vcf`), {
    params: Promise.resolve({ slug }),
  })

/** Runs `run` with `console.error` collected instead of printed. */
async function logged<T>(run: () => Promise<T>) {
  const lines: string[] = []
  const original = console.error
  console.error = (...args: unknown[]) => {
    lines.push(args.map(String).join(" "))
  }
  try {
    return { result: await run(), lines }
  } finally {
    console.error = original
  }
}

const pirmin = {
  name: "Pirmin Troger",
  email: "pirmin@example.com",
  phone: "+3460000000",
  region: "Sales Europe",
  whatsapp: true,
}

async function main() {
  console.log("\n1. A card that is switched on")
  {
    backend(() => json(200, { card: pirmin }))
    const { result: response, lines } = await logged(() => ask("Pirmin-Troger"))
    const body = await response.text()

    equal(response.status, 200, "answers 200")
    equal(
      body,
      buildVCard(cardFromRep("pirmin-troger", pirmin), getSiteUrl()),
      "the body is the card's vCard, the one its page offers"
    )
    assert(
      body.startsWith("BEGIN:VCARD\r\n") && body.endsWith("END:VCARD\r\n"),
      "which is a vCard"
    )
    equal(
      response.headers.get("content-type"),
      "text/vcard; charset=utf-8",
      "served as text/vcard, which makes an iPhone open its new-contact sheet"
    )
    equal(
      response.headers.get("content-disposition"),
      `inline; filename="${vcardFileName(cardFromRep("pirmin-troger", pirmin))}"`,
      "inline, under the person's name"
    )
    equal(
      response.headers.get("content-disposition"),
      'inline; filename="Pirmin_Troger_InfinYtree.vcf"',
      "which is Pirmin_Troger_InfinYtree.vcf"
    )
    equal(
      response.headers.get("cache-control"),
      "no-store",
      "never cached: a card switched off must be gone at the next visit"
    )
    equal(
      asked,
      ["http://backend.test/sales-cards/pirmin-troger"],
      "one request, for the address in lower case, whatever was typed"
    )
    equal(lines, [], "nothing is logged")
  }

  console.log("\n2. No such card, and what can't be an address")
  {
    backend(() => json(200, { card: null }))
    const { result: response, lines } = await logged(() => ask("nobody-here"))

    equal(response.status, 404, "no card at the address is a 404")
    equal(await response.text(), "Nicht gefunden", "which says so in German")
    equal(
      response.headers.get("content-type"),
      "text/plain; charset=utf-8",
      "as plain text"
    )
    equal(response.headers.get("cache-control"), "no-store", "and is never cached")
    equal(response.headers.get("retry-after"), null, "with no invitation to retry")
    equal(lines, [], "not a failure, so nothing is logged")
  }
  for (const raw of [
    "ab",
    "Pirmin Troger",
    "../x",
    "a.b",
    "a".repeat(61),
    "pirmin--troger",
  ]) {
    backend(() => json(200, { card: pirmin }))
    const response = await ask(raw)
    const label = JSON.stringify(raw.length > 20 ? `${raw.length} characters` : raw)

    equal(response.status, 404, `${label} is a 404`)
    equal(await response.text(), "Nicht gefunden", `${label} says so too`)
    equal(asked.length, 0, `${label}: the backend is not asked`)
  }

  console.log("\n3. The backend can't be asked or answers badly")
  const failures: [string, () => Response | Promise<Response>][] = [
    ["a 500", () => json(500, { message: "boom" })],
    ["a 404 from the wrong address", () => json(404, { message: "Not found" })],
    ["a web page instead of JSON", () => new Response("<html></html>", { status: 200 })],
    ["a backend that is down", () => { throw new Error("connect ECONNREFUSED 127.0.0.1:9000") }],
    ["an answer that is not a card", () => json(200, { card: { name: "x" } })],
  ]
  for (const [label, answer] of failures) {
    backend(answer)
    const { result: response, lines } = await logged(() => ask("pirmin-troger"))
    const body = await response.text()

    equal(response.status, 503, `${label}: 503`)
    equal(response.headers.get("retry-after"), "30", `${label}: asks to retry in 30 seconds`)
    equal(response.headers.get("cache-control"), "no-store", `${label}: never cached`)
    assert(!body.includes("BEGIN:VCARD") && body.length > 0, `${label}: a message, never a vCard`)
    assert(
      lines.length === 1 && lines[0].startsWith("[team-card]"),
      `${label}: the failure is in the log, in one line`
    )
  }

  // ===========================================================================
  console.log(`\n${"─".repeat(40)}`)
  console.log(`Passed: ${passed}  Failed: ${failed}`)
  if (failed > 0) {
    console.error("SOME TESTS FAILED")
    process.exit(1)
  } else {
    console.log("All tests passed.")
  }
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
