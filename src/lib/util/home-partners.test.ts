/**
 * The home page's partners band: what the store's metadata gives.
 *
 * Run:  npx tsx src/lib/util/home-partners.test.ts
 */
import assert from "node:assert/strict"
import { MAX_PARTNERS, PARTNER_KEYS, getHomePartners } from "./home-partners"

let passed = 0
const test = (name: string, run: () => void) => {
  run()
  passed++
  console.log(`  ✓ ${name}`)
}

const PHOTO = "/static/1795819918550-lobby.jpg"
const LOGO = "https://media.example.com/logo.png"
const list = (entries: unknown[]) => ({ [PARTNER_KEYS.list]: JSON.stringify(entries) })

test("the keys are the ones the admin box saves", () => {
  assert.deepEqual(PARTNER_KEYS, { list: "home_partners", hidden: "home_partners_hidden" })
})

test("no metadata, no list or an empty list means no band", () => {
  assert.equal(getHomePartners(undefined), null)
  assert.equal(getHomePartners({}), null)
  assert.equal(getHomePartners(list([])), null)
  assert.equal(getHomePartners({ home_partners: "not json" }), null)
  assert.equal(getHomePartners({ home_partners: "{}" }), null)
})

test("a partner with a name and a picture is shown, trimmed", () => {
  assert.deepEqual(
    getHomePartners(list([{ name: "  Hotel  Sacher ", place: "Wien", photo: PHOTO, url: "https://sacher.com" }])),
    [{ name: "Hotel Sacher", place: "Wien", photo: PHOTO, url: "https://sacher.com" }]
  )
})

test("a logo alone is a picture too; an array works as well as JSON text", () => {
  assert.deepEqual(getHomePartners({ home_partners: [{ name: "A", logo: LOGO }] }), [{ name: "A", logo: LOGO }])
})

test("no name or no picture leaves the partner out", () => {
  assert.deepEqual(
    getHomePartners(list([{ name: "", photo: PHOTO }, { name: "B" }, null, "x", { name: "C", photo: PHOTO }])),
    [{ name: "C", photo: PHOTO }]
  )
})

test("unsafe addresses are dropped", () => {
  assert.equal(getHomePartners(list([{ name: "A", photo: "javascript:alert(1)" }])), null)
  assert.equal(getHomePartners(list([{ name: "A", photo: "//evil.com/x.jpg" }])), null)
  assert.deepEqual(
    getHomePartners(list([{ name: "A", photo: PHOTO, url: "javascript:alert(1)" }])),
    [{ name: "A", photo: PHOTO }]
  )
  assert.deepEqual(
    getHomePartners(list([{ name: "A", photo: PHOTO, url: "mailto:a@b.c" }])),
    [{ name: "A", photo: PHOTO }]
  )
})

test("hidden keeps the band off", () => {
  assert.equal(getHomePartners({ ...list([{ name: "A", photo: PHOTO }]), home_partners_hidden: "true" }), null)
})

test(`at most ${MAX_PARTNERS} partners`, () => {
  const many = Array.from({ length: 40 }, (_, i) => ({ name: `P${i}`, photo: PHOTO }))
  assert.equal(getHomePartners(list(many))?.length, MAX_PARTNERS)
})

console.log(`\n${passed} passed`)
