/**
 * The two lookups behind the team pages: one card by its address, and the list
 * of every card that is switched on. Both ask the sales commission plugin's
 * public routes, which always answer 200 (`{ card: null }` is "no such card").
 *
 * Run:  npx tsx src/lib/data/team-card.test.ts
 *
 * Covers:
 *  1. A card is found, asked for in lower case, never cached, with a time limit,
 *     with its title when it has one
 *  2. No such card, and an address that can't be one (no backend call at all)
 *  3. Every way the backend can fail or answer badly: "unavailable", logged in one line
 *  4. The list: its items, an empty list, and every way it can fail
 */

import { cardFromRep } from "../team/business-card"
import { retrieveTeamCard, retrieveTeamCards } from "./team-card"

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
// Stand-ins for the backend
// ---------------------------------------------------------------------------

type Call = { url: string; init?: RequestInit }

/** A fetcher that records what it was asked and answers with `respond`. */
const backend = (respond: (url: string) => Response | Promise<Response>) => {
  const calls: Call[] = []
  const fetcher = (async (input: unknown, init?: RequestInit) => {
    calls.push({ url: String(input), init })
    return respond(String(input))
  }) as unknown as typeof fetch

  return { fetcher, calls }
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { "content-type": "application/json" },
  })

const webPage = (status = 200) =>
  new Response("<!DOCTYPE html><html><body>Page not found</body></html>", {
    status,
    headers: { "content-type": "text/html" },
  })

const timeout = () =>
  Object.assign(new Error("The operation was aborted due to timeout"), {
    name: "TimeoutError",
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

const OPTIONS = { baseUrl: "http://backend" }

const pirmin = {
  name: "Pirmin Troger",
  email: "pirmin@example.com",
  phone: "+3460000000",
  region: "Sales Europe",
  whatsapp: true,
}

async function main() {
  console.log("\n1. A card is found")
  {
    const { fetcher, calls } = backend(() => json(200, { card: pirmin }))
    const { result, lines } = await logged(() =>
      retrieveTeamCard("Pirmin-Troger", { ...OPTIONS, fetcher })
    )

    equal(
      result,
      { status: "found", card: cardFromRep("pirmin-troger", pirmin) },
      "the five fields become the card at the address that was asked for"
    )
    equal(calls.length, 1, "one request")
    equal(
      calls[0]?.url,
      "http://backend/sales-cards/pirmin-troger",
      "asked in lower case, whatever the visitor typed"
    )
    equal(calls[0]?.init?.cache, "no-store", "never cached: a card switched off is gone at the next visit")
    assert(calls[0]?.init?.signal instanceof AbortSignal, "with a time limit")
    equal(lines, [], "nothing is logged for a card that was found")
  }
  {
    const extra = { ...pirmin, id: "srep_1", notes: "private" }
    const { fetcher } = backend(() => json(200, { card: extra }))
    const result = await retrieveTeamCard("pirmin-troger", { ...OPTIONS, fetcher })

    equal(
      result,
      { status: "found", card: cardFromRep("pirmin-troger", pirmin) },
      "a field the backend adds later is ignored, never passed on to the page"
    )
  }
  {
    const { fetcher } = backend(() =>
      json(200, { card: { ...pirmin, phone: null, region: null } })
    )
    const result = await retrieveTeamCard("pirmin-troger", { ...OPTIONS, fetcher })

    equal(
      result,
      {
        status: "found",
        card: cardFromRep("pirmin-troger", { ...pirmin, phone: null, region: null }),
      },
      "a card with no phone and no region is a card"
    )
  }
  {
    const titled = { ...pirmin, title: "Sales Director" }
    const { fetcher } = backend(() => json(200, { card: titled }))
    const result = await retrieveTeamCard("pirmin-troger", { ...OPTIONS, fetcher })

    equal(
      result,
      { status: "found", card: cardFromRep("pirmin-troger", titled) },
      "a card's title is passed on to the card"
    )
    equal(
      result.status === "found" ? result.card.role : undefined,
      "Sales Director",
      "as the line above the name"
    )
  }
  {
    const { fetcher } = backend(() =>
      json(200, { card: { ...pirmin, title: null } })
    )
    const result = await retrieveTeamCard("pirmin-troger", { ...OPTIONS, fetcher })

    equal(
      result,
      { status: "found", card: cardFromRep("pirmin-troger", pirmin) },
      "a card whose title is null is the card without one"
    )
  }

  console.log("\n2. No such card, and what can't be an address")
  {
    const { fetcher, calls } = backend(() => json(200, { card: null }))
    const { result, lines } = await logged(() =>
      retrieveTeamCard("nobody-here", { ...OPTIONS, fetcher })
    )

    equal(result, { status: "none" }, "{ card: null } is no such card")
    equal(calls.length, 1, "which took one request")
    equal(lines, [], "and isn't a failure: nothing is logged")
  }
  for (const raw of [
    "ab",
    "Pirmin Troger",
    "../x",
    "a.b",
    "a".repeat(61),
    "",
    "pirmin--troger",
  ]) {
    const { fetcher, calls } = backend(() => json(200, { card: pirmin }))
    const result = await retrieveTeamCard(raw, { ...OPTIONS, fetcher })

    equal(result, { status: "none" }, `${JSON.stringify(raw.length > 20 ? `${raw.length} characters` : raw)} is none`)
    equal(calls.length, 0, "and the backend is not asked")
  }

  console.log("\n3. The backend fails or answers badly")
  const badAnswers: [string, () => Response | Promise<Response>][] = [
    ["a 404 (a backend without the routes, or the wrong address)", () => json(404, { message: "Not found" })],
    ["a 404 web page", () => webPage(404)],
    ["a 500", () => json(500, { message: "boom" })],
    ["a 503 that still carries a card", () => json(503, { card: pirmin })],
    ["a web page instead of JSON", () => webPage(200)],
    ["a fetch that throws", () => { throw new Error("connect ECONNREFUSED 127.0.0.1:9000") }],
    ["a timeout", () => { throw timeout() }],
    ["JSON null", () => json(200, null)],
    ["a list instead of an object", () => json(200, [])],
    ["an empty object", () => json(200, {})],
    ["a card that is text", () => json(200, { card: "x" })],
    ["a card that is a list", () => json(200, { card: [] })],
    ["a card with an empty name", () => json(200, { card: { ...pirmin, name: "" } })],
    ["a card with a blank name", () => json(200, { card: { ...pirmin, name: "   " } })],
    ["a card with no email", () => json(200, { card: { ...pirmin, email: "" } })],
    ["a card with only a name", () => json(200, { card: { name: "x" } })],
    ["a phone that is a number", () => json(200, { card: { ...pirmin, phone: 3460000000 } })],
    ["a region that is a number", () => json(200, { card: { ...pirmin, region: 5 } })],
    ["a title that is a number", () => json(200, { card: { ...pirmin, title: 5 } })],
    ["a title that is a list", () => json(200, { card: { ...pirmin, title: ["x"] } })],
    ["a WhatsApp switch that is text", () => json(200, { card: { ...pirmin, whatsapp: "yes" } })],
    ["no WhatsApp switch", () => json(200, { card: { name: pirmin.name, email: pirmin.email, phone: pirmin.phone, region: pirmin.region } })],
  ]
  for (const [label, answer] of badAnswers) {
    const { fetcher } = backend(answer)
    const { result, lines } = await logged(() =>
      retrieveTeamCard("pirmin-troger", { ...OPTIONS, fetcher })
    )

    equal(result, { status: "unavailable" }, `${label}: unavailable`)
    assert(
      lines.length === 1 && lines[0].startsWith("[team-card]") && !/\n\s+at /.test(lines[0]),
      `${label}: one line in the log, no stack trace`
    )
  }
  {
    const { fetcher } = backend(() => webPage(200))
    const { lines } = await logged(() =>
      retrieveTeamCard("pirmin-troger", { ...OPTIONS, fetcher })
    )

    assert(
      lines[0]?.includes("MEDUSA_BACKEND_URL") ?? false,
      "a web page where JSON should be says which setting is probably wrong"
    )
  }

  console.log("\n4. The list of cards")
  const listed = [
    { slug: "martin-wolf", name: "Martin Wolf", region: "Tirol, Österreich" },
    { slug: "pirmin-troger", name: "Pirmin Troger", region: "Sales Europe" },
    { slug: "eva-muster", name: "Eva Muster", region: null },
  ]
  {
    const { fetcher, calls } = backend(() => json(200, { cards: listed }))
    const { result, lines } = await logged(() =>
      retrieveTeamCards({ ...OPTIONS, fetcher })
    )

    equal(result, { status: "ok", cards: listed }, "the items come through in the backend's order")
    equal(calls[0]?.url, "http://backend/sales-cards", "from /sales-cards")
    equal(calls[0]?.init?.cache, "no-store", "never cached")
    assert(calls[0]?.init?.signal instanceof AbortSignal, "with a time limit")
    equal(lines, [], "nothing is logged")
  }
  {
    const withExtras = listed.map((item) => ({ ...item, email: "x@y.com", id: "srep_1" }))
    const { fetcher } = backend(() => json(200, { cards: withExtras }))
    const result = await retrieveTeamCards({ ...OPTIONS, fetcher })

    equal(result, { status: "ok", cards: listed }, "only slug, name and region are kept of each item")
  }
  {
    const { fetcher } = backend(() => json(200, { cards: [] }))

    equal(
      await retrieveTeamCards({ ...OPTIONS, fetcher }),
      { status: "ok", cards: [] },
      "no card switched on is an empty list, not a failure"
    )
  }
  const badLists: [string, () => Response | Promise<Response>][] = [
    ["a 404", () => json(404, {})],
    ["a 500", () => json(500, {})],
    ["a 503 that still carries a list", () => json(503, { cards: listed })],
    ["a web page instead of JSON", () => webPage(200)],
    ["a fetch that throws", () => { throw new Error("connect ECONNREFUSED") }],
    ["a timeout", () => { throw timeout() }],
    ["JSON null", () => json(200, null)],
    ["no cards key", () => json(200, {})],
    ["cards that is text", () => json(200, { cards: "x" })],
    ["an item that is null", () => json(200, { cards: [listed[0], null] })],
    ["an item with a slug that isn't an address", () => json(200, { cards: [{ slug: "Bad Slug", name: "X Y", region: null }] })],
    ["an item with no slug", () => json(200, { cards: [{ name: "X Y", region: null }] })],
    ["an item with an empty name", () => json(200, { cards: [{ slug: "x-y-z", name: "", region: null }] })],
    ["an item with a region that is a number", () => json(200, { cards: [{ slug: "x-y-z", name: "X Y", region: 3 }] })],
  ]
  for (const [label, answer] of badLists) {
    const { fetcher } = backend(answer)
    const { result, lines } = await logged(() =>
      retrieveTeamCards({ ...OPTIONS, fetcher })
    )

    equal(result, { status: "unavailable" }, `${label}: unavailable`)
    assert(
      lines.length === 1 && lines[0].startsWith("[team-card]") && !/\n\s+at /.test(lines[0]),
      `${label}: one line in the log, no stack trace`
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
