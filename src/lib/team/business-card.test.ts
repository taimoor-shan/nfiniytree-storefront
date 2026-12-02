/**
 * The team's business cards: the contact file and the address the proxy serves.
 *
 * Run:  npx tsx src/lib/team/business-card.test.ts
 *
 * Covers:
 *  1. The links built from a card (call, mail, WhatsApp, page, contact file)
 *  2. The vCard: exact content, CRLF endings, escaping, line length
 *  3. Which paths are card pages, and which one is the list of cards
 *  4. Christoph Thomann's card: links, description and the exact contact file
 *  5. Every card: own address, and the number shown is the number saved
 *  6. A card built from the admin's data (the two code cards must come out equal)
 *  7. The phone rule, the same as the plugin's
 *  8. A card without a usable phone: no call, no WhatsApp, no TEL line
 *  9. Empty region, one-word and awkward names, and a region read as places
 * 10. The title above the name, set in the admin (Persönliche Beratung without one)
 */

import { isDeepStrictEqual } from "node:util"

import {
  CHRISTOPH_THOMANN,
  DEFAULT_CARD_TITLE,
  MARTIN_WOLF,
  buildVCard,
  cardDescription,
  cardEyebrow,
  cardFromRep,
  cardTitle,
  escapeVCardText,
  fullName,
  mailtoHref,
  normalizePhone,
  pagePath,
  regionPlaces,
  telHref,
  vcardFileName,
  vcardPath,
  whatsappHref,
} from "./business-card"
import {
  TEAM_CARD_LOCALE,
  isTeamCardPath,
  isTeamIndexPath,
  normalizeCardSlug,
} from "./card-path"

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

function assertEqual(actual: unknown, expected: unknown, label: string) {
  const ok = actual === expected
  assert(ok, label)
  if (!ok) {
    console.error(`      expected: ${JSON.stringify(expected)}`)
    console.error(`      actual:   ${JSON.stringify(actual)}`)
  }
}

/** Same keys and values, in any order; a key holding `undefined` is not the same as no key. */
function assertDeepEqual(actual: unknown, expected: unknown, label: string) {
  const ok = isDeepStrictEqual(actual, expected)
  assert(ok, label)
  if (!ok) {
    console.error(`      expected: ${JSON.stringify(expected)}`)
    console.error(`      actual:   ${JSON.stringify(actual)}`)
  }
}

function section(title: string) {
  console.log(`\n${title}`)
}

// ---------------------------------------------------------------------------
// Tests
// ---------------------------------------------------------------------------

// Martin's card has no role for now (it is commented out in business-card.ts).
// The same card with one keeps the role paths covered.
const withRole = { ...MARTIN_WOLF, role: "Sales Director" }

section("1. The links built from a card")
assertEqual(fullName(MARTIN_WOLF), "Martin Wolf", "full name")
assertEqual(
  cardTitle(MARTIN_WOLF),
  "Tirol, Österreich",
  "without a role, the title saved to the phone is the place the card shows"
)
assertEqual(
  cardTitle(withRole),
  "Sales Director – Tirol, Österreich",
  "with a role, the title is role and place"
)
assertEqual(
  cardDescription(MARTIN_WOLF),
  "Digitale Visitenkarte von Martin Wolf bei InfinYtree (Tirol): anrufen, eine E-Mail schreiben oder den Kontakt speichern.",
  "the page description without a role"
)
assertEqual(
  cardDescription(withRole),
  "Digitale Visitenkarte von Martin Wolf, Sales Director Tirol bei InfinYtree: anrufen, eine E-Mail schreiben oder den Kontakt speichern.",
  "the page description with a role"
)
assertEqual(telHref(MARTIN_WOLF), "tel:+436648241498", "call link keeps the + and no spaces")
assertEqual(mailtoHref(MARTIN_WOLF), "mailto:martin@infinytree.com", "mail link")
assertEqual(
  whatsappHref(MARTIN_WOLF),
  "https://wa.me/436648241498",
  "WhatsApp link is digits only, no +"
)
assertEqual(pagePath(MARTIN_WOLF), "/team/martin-wolf", "page address")
assertEqual(vcardPath(MARTIN_WOLF), "/team/martin-wolf.vcf", "contact file address")
assertEqual(
  vcardFileName(MARTIN_WOLF),
  "Martin_Wolf_InfinYtree.vcf",
  "the saved file's name"
)

section("2. The vCard")
const vcard = buildVCard(MARTIN_WOLF, "https://infinytree.com")
assertEqual(
  vcard,
  [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "N:Wolf;Martin;;;",
    "FN:Martin Wolf",
    "ORG:InfinYtree",
    "TITLE:Tirol\\, Österreich",
    "TEL;TYPE=WORK,CELL:+436648241498",
    "EMAIL;TYPE=WORK:martin@infinytree.com",
    "URL:https://infinytree.com/",
    "END:VCARD",
    "",
  ].join("\r\n"),
  "exact content: the prepared card without its role, comma escaped, canonical address"
)
assert(vcard.endsWith("END:VCARD\r\n"), "the last line ends in CRLF too")
assert(!/(^|[^\r])\n/.test(vcard), "no bare line feeds")
assert(
  vcard.split("\r\n").every((line) => Buffer.byteLength(line, "utf8") <= 75),
  "no line is longer than 75 bytes, so none needs folding"
)
assert(
  buildVCard(withRole, "https://infinytree.com").includes(
    "\r\nTITLE:Sales Director – Tirol\\, Österreich\r\n"
  ),
  "with a role, the title line carries role and place"
)
assert(!vcard.includes("undefined"), "nothing in the contact file reads 'undefined'")
assert(
  !cardDescription(MARTIN_WOLF).includes("undefined"),
  "nor does the page description"
)

assertEqual(
  escapeVCardText("a,b;c\\d\ne"),
  "a\\,b\\;c\\\\d\\ne",
  "comma, semicolon, backslash and line break are escaped"
)
assertEqual(escapeVCardText("Österreich"), "Österreich", "umlauts stay as they are")

section("3. Which paths are card pages")
assert(isTeamCardPath("/team/martin-wolf"), "/team/martin-wolf")
assert(isTeamCardPath("/team/martin-wolf/"), "a trailing slash is fine")
assert(isTeamCardPath("/team/someone-else"), "any name: an unknown one is a 404 in German, not a market redirect")
assert(!isTeamCardPath("/team"), "/team is not a card")
assert(!isTeamCardPath("/team/"), "/team/ is not a card")
assert(!isTeamCardPath("/team/martin-wolf/extra"), "nothing below a card")
assert(!isTeamCardPath("/team/martin-wolf.vcf"), "the contact file is not a page")
assert(!isTeamCardPath("/hu/team/martin-wolf"), "a market's own /team stays a market route")
assert(!isTeamCardPath("/teams/martin-wolf"), "/teams is another path")
assert(!isTeamCardPath("/store"), "the shop's own routes")
assertEqual(TEAM_CARD_LOCALE, "de-AT", "the cards are German, Austria's dictionary")

// `/team` itself lists the cards: the proxy serves it like a card (outside the
// markets, in German), but it is not one
assert(isTeamIndexPath("/team"), "/team is the list of cards")
assert(isTeamIndexPath("/team/"), "a trailing slash is fine")
assert(!isTeamIndexPath("/team/martin-wolf"), "a card is not the list")
assert(!isTeamIndexPath("/team/martin-wolf/"), "nor with a trailing slash")
assert(!isTeamIndexPath("/team/martin-wolf.vcf"), "a contact file is not the list")
assert(!isTeamIndexPath("/team.vcf"), "a file next to the folder is not the list")
assert(!isTeamIndexPath("/teams"), "/teams is another path")
assert(!isTeamIndexPath("/hu/team"), "a market's own /team stays a market route")
assert(!isTeamIndexPath("/"), "the home page is not the list")

// The address as a visitor typed it: the same rule as the plugin's normalizeCardSlug,
// which is why this file has no imports (the proxy loads it)
for (const [raw, slug] of [
  ["pirmin-troger", "pirmin-troger"],
  ["Pirmin-Troger", "pirmin-troger"],
  [" pirmin-troger ", "pirmin-troger"],
  ["martin-wolf", "martin-wolf"],
  ["a1b", "a1b"],
  ["a".repeat(60), "a".repeat(60)],
] as const) {
  assertEqual(
    normalizeCardSlug(raw),
    slug,
    `the address ${JSON.stringify(raw)} is read as ${JSON.stringify(slug)}`
  )
}
for (const raw of [
  "ab",
  "a".repeat(61),
  "pirmin troger",
  "../x",
  "a.b",
  "",
  "   ",
  "pirmin--troger",
  "-pirmin",
  "pirmin-",
  "pirmin_troger",
  "pirmin/troger",
  "pïrmin",
]) {
  assertEqual(
    normalizeCardSlug(raw),
    null,
    `${JSON.stringify(raw.length > 20 ? `${raw.slice(0, 8)}… (${raw.length} characters)` : raw)} is not an address`
  )
}

section("4. Christoph Thomann's card")
assertEqual(fullName(CHRISTOPH_THOMANN), "Christoph Thomann", "full name")
assertEqual(pagePath(CHRISTOPH_THOMANN), "/team/christoph-thomann", "page address")
assertEqual(
  vcardPath(CHRISTOPH_THOMANN),
  "/team/christoph-thomann.vcf",
  "contact file address"
)
assertEqual(
  vcardFileName(CHRISTOPH_THOMANN),
  "Christoph_Thomann_InfinYtree.vcf",
  "the saved file's name"
)
assertEqual(telHref(CHRISTOPH_THOMANN), "tel:+436643079229", "call link")
assertEqual(
  mailtoHref(CHRISTOPH_THOMANN),
  "mailto:christoph@infinytree.com",
  "mail link"
)
assertEqual(
  whatsappHref(CHRISTOPH_THOMANN),
  "https://wa.me/436643079229",
  "WhatsApp link is digits only, no +"
)
assertEqual(
  cardTitle(CHRISTOPH_THOMANN),
  "Österreich",
  "no role and one place: the title saved to the phone is the country"
)
assertEqual(
  cardDescription(CHRISTOPH_THOMANN),
  "Digitale Visitenkarte von Christoph Thomann bei InfinYtree (Österreich): anrufen, eine E-Mail schreiben oder den Kontakt speichern.",
  "the page description"
)
assertEqual(
  buildVCard(CHRISTOPH_THOMANN, "https://infinytree.com"),
  [
    "BEGIN:VCARD",
    "VERSION:3.0",
    "N:Thomann;Christoph;;;",
    "FN:Christoph Thomann",
    "ORG:InfinYtree",
    "TITLE:Österreich",
    "TEL;TYPE=WORK,CELL:+436643079229",
    "EMAIL;TYPE=WORK:christoph@infinytree.com",
    "URL:https://infinytree.com/",
    "END:VCARD",
    "",
  ].join("\r\n"),
  "exact content of the contact file"
)

section("5. Every card")
const cards = [MARTIN_WOLF, CHRISTOPH_THOMANN]
assertEqual(
  new Set(cards.map((card) => card.slug)).size,
  cards.length,
  "no two cards share an address"
)
for (const card of cards) {
  const who = fullName(card)
  assert(
    isTeamCardPath(pagePath(card)),
    `${who}: the proxy serves the address as a card page`
  )
  assert(
    !isTeamCardPath(vcardPath(card)),
    `${who}: the contact file is left to its own route`
  )
  assert(
    !isTeamIndexPath(pagePath(card)),
    `${who}: the address is a card, never the list`
  )
  assertEqual(
    card.phone,
    `+${card.phoneDisplay?.replace(/\D/g, "")}`,
    `${who}: the number shown is the number that is dialled and saved`
  )
  assert(
    /^\+\d{8,15}$/.test(card.phone ?? ""),
    `${who}: the number is in international format`
  )
  assert(card.whatsapp, `${who}: the code cards have always offered WhatsApp`)
  assert(
    /^[a-z0-9._-]+@infinytree\.com$/.test(card.email),
    `${who}: a lowercase company address`
  )
  assert(
    !buildVCard(card, "https://infinytree.com").includes("undefined"),
    `${who}: nothing in the contact file reads 'undefined'`
  )
}

section("6. A card built from the admin's data")
const SITE = "https://infinytree.com"

const martinFromAdmin = cardFromRep("martin-wolf", {
  name: "Martin Wolf",
  email: "martin@infinytree.com",
  phone: "+43 664 8241498",
  region: "Tirol, Österreich",
  whatsapp: true,
})
assertDeepEqual(
  martinFromAdmin,
  MARTIN_WOLF,
  "Martin's admin record gives exactly his code card"
)
assertEqual(
  buildVCard(martinFromAdmin, SITE),
  buildVCard(MARTIN_WOLF, SITE),
  "and the same contact file, byte for byte"
)

const christophFromAdmin = cardFromRep("christoph-thomann", {
  name: "Christoph Thomann",
  email: "christoph@infinytree.com",
  phone: "+43 664 3079229",
  region: "Österreich",
  whatsapp: true,
})
assertDeepEqual(
  christophFromAdmin,
  CHRISTOPH_THOMANN,
  "Christoph's admin record gives exactly his code card"
)
assertEqual(
  buildVCard(christophFromAdmin, SITE),
  buildVCard(CHRISTOPH_THOMANN, SITE),
  "and the same contact file, byte for byte"
)

const pirmin = cardFromRep("pirmin-troger", {
  name: "Pirmin Troger",
  email: "pirmin@example.com",
  phone: "+3460000000",
  region: "Sales Europe",
  whatsapp: true,
})
assertEqual(
  cardDescription(pirmin),
  "Digitale Visitenkarte von Pirmin Troger bei InfinYtree (Sales Europe): anrufen, eine E-Mail schreiben oder den Kontakt speichern.",
  "Pirmin's page description"
)
const pirminLines = buildVCard(pirmin, SITE).split("\r\n")
for (const line of [
  "N:Troger;Pirmin;;;",
  "FN:Pirmin Troger",
  "TITLE:Sales Europe",
  "TEL;TYPE=WORK,CELL:+3460000000",
  "EMAIL;TYPE=WORK:pirmin@example.com",
]) {
  assert(pirminLines.includes(line), `Pirmin's contact file has the line ${line}`)
}
assertEqual(telHref(pirmin), "tel:+3460000000", "Pirmin's call link")
assertEqual(
  whatsappHref(pirmin),
  "https://wa.me/3460000000",
  "Pirmin's WhatsApp link"
)
assertEqual(pagePath(pirmin), "/team/pirmin-troger", "Pirmin's page address")
assertEqual(
  vcardPath(pirmin),
  "/team/pirmin-troger.vcf",
  "Pirmin's contact file address is the same shape as the code cards'"
)
assertEqual(
  vcardFileName(pirmin),
  "Pirmin_Troger_InfinYtree.vcf",
  "Pirmin's saved file name"
)

assertDeepEqual(
  cardFromRep("anna-maria-mueller", {
    name: "  Anna   Maria  Müller ",
    email: "anna@infinytree.com",
    phone: " 0043  664 8241498 ",
    region: "  Tirol ,  Österreich , ",
    whatsapp: false,
  }),
  {
    slug: "anna-maria-mueller",
    firstName: "Anna Maria",
    lastName: "Müller",
    organisation: "InfinYtree",
    place: ["Tirol", "Österreich"],
    phone: "+436648241498",
    phoneDisplay: "0043 664 8241498",
    email: "anna@infinytree.com",
    whatsapp: false,
  },
  "whitespace is collapsed, the name splits at its last space, the region at its commas, and the number is cleaned but shown as typed"
)

section("7. The phone rule, the same as the plugin's")
// The plugin's own table (normalizeCardPhone): this rule is written twice, so both sides run these cases
for (const [input, expected] of [
  ["+43 664 8241498", "+436648241498"],
  ["0043 664 8241498", "+436648241498"],
  ["+43 (664) 824-1498", "+436648241498"],
  ["+43 664 824–1498", "+436648241498"],
  ["+3460000000", "+3460000000"],
  ["+12345678", "+12345678"],
  ["+123456789012345", "+123456789012345"],
] as const) {
  assertEqual(normalizePhone(input), expected, `${JSON.stringify(input)} is ${expected}`)
}
for (const input of [
  "0664 8241498",
  "+1234567",
  "+1234567890123456",
  "+43 664 82x1498",
  "+",
  "",
  "   ",
  null,
  undefined,
]) {
  assertEqual(
    normalizePhone(input),
    undefined,
    `${JSON.stringify(input)} is not an international number`
  )
}

section("8. A card without a usable phone")
for (const [label, phone] of [
  ["a number without a country code", "0664 1234567"],
  ["no number", null],
] as const) {
  const card = cardFromRep("eva-muster", {
    name: "Eva Muster",
    email: "eva@infinytree.com",
    phone,
    region: "Tirol",
    whatsapp: true,
  })
  const file = buildVCard(card, SITE)

  assert(
    !("phone" in card) && !("phoneDisplay" in card),
    `${label}: the card holds no phone at all`
  )
  assertEqual(telHref(card), null, `${label}: no call link`)
  assertEqual(
    whatsappHref(card),
    null,
    `${label}: no WhatsApp link, although WhatsApp is switched on`
  )
  assert(
    !file.split("\r\n").some((line) => line.startsWith("TEL")),
    `${label}: no TEL line in the contact file`
  )
  assertEqual(
    cardDescription(card),
    "Digitale Visitenkarte von Eva Muster bei InfinYtree (Tirol): eine E-Mail schreiben oder den Kontakt speichern.",
    `${label}: the description doesn't offer calling`
  )
  assert(
    !file.includes("undefined") && !cardDescription(card).includes("undefined"),
    `${label}: nothing reads 'undefined'`
  )
}

const noWhatsapp = cardFromRep("eva-muster", {
  name: "Eva Muster",
  email: "eva@infinytree.com",
  phone: "+43 664 8241498",
  region: "Tirol",
  whatsapp: false,
})
assertEqual(
  telHref(noWhatsapp),
  "tel:+436648241498",
  "WhatsApp switched off: the call link stays"
)
assertEqual(
  whatsappHref(noWhatsapp),
  null,
  "WhatsApp switched off: no WhatsApp link"
)

section("9. Empty region, one-word and awkward names")
// A region is the places it names, the specific one first: the card shows them
// joined by dots and the list of cards reads them the same way
assertDeepEqual(
  regionPlaces("Tirol, Österreich"),
  ["Tirol", "Österreich"],
  "a region is split at its commas"
)
assertDeepEqual(
  regionPlaces("  Sales \n Europe ,, "),
  ["Sales Europe"],
  "spaces and line breaks collapse and empty places are dropped"
)
for (const region of [null, undefined, "", " , "]) {
  assertDeepEqual(
    regionPlaces(region),
    [],
    `region ${JSON.stringify(region)} names no place`
  )
}

const CARD_LINE = /^(BEGIN|VERSION|N|FN|ORG|TITLE|TEL|EMAIL|URL|END)[:;]/
for (const region of [null, "", " , "]) {
  const card = cardFromRep("eva-muster", {
    name: "Eva Muster",
    email: "eva@infinytree.com",
    phone: "+43 664 8241498",
    region,
    whatsapp: true,
  })
  const file = buildVCard(card, SITE)
  const description = cardDescription(card)
  const label = `region ${JSON.stringify(region)}`

  assertDeepEqual(card.place, [], `${label}: no place`)
  assertEqual(cardTitle(card), "", `${label}: no title`)
  assert(
    !file.split("\r\n").some((line) => line.startsWith("TITLE")),
    `${label}: no TITLE line in the contact file`
  )
  assertEqual(
    description,
    "Digitale Visitenkarte von Eva Muster bei InfinYtree: anrufen, eine E-Mail schreiben oder den Kontakt speichern.",
    `${label}: the description has no empty parentheses`
  )
  assert(
    !description.includes("undefined") && !file.includes("undefined"),
    `${label}: nothing reads 'undefined'`
  )
}

const madonna = cardFromRep("madonna", {
  name: "Madonna",
  email: "madonna@infinytree.com",
  phone: "+43 664 8241498",
  region: "Wien",
  whatsapp: true,
})
const madonnaLines = buildVCard(madonna, SITE).split("\r\n")
assertEqual(fullName(madonna), "Madonna", "a one-word name is the full name")
assert(madonnaLines.includes("N:;Madonna;;;"), "a one-word name is all first name in N")
assert(madonnaLines.includes("FN:Madonna"), "and FN is the word alone")
assertEqual(
  vcardFileName(madonna),
  "Madonna_InfinYtree.vcf",
  "a one-word name leaves no empty part in the file name"
)

assertEqual(
  vcardFileName(
    cardFromRep("zoe", {
      name: "Zoë O'Brien-Müller",
      email: "zoe@infinytree.com",
      phone: null,
      region: null,
      whatsapp: true,
    })
  ),
  "Zoe_O_Brien-Muller_InfinYtree.vcf",
  "accents are dropped and the apostrophe becomes an underscore in the file name"
)
assertEqual(
  vcardFileName(MARTIN_WOLF),
  "Martin_Wolf_InfinYtree.vcf",
  "Martin's file name is the one already in print"
)

const awkward = cardFromRep("awkward", {
  name: 'Ann "The\nBoss"\r\nLee',
  email: "ann@infinytree.com",
  phone: "+43 664 8241498",
  region: "Tirol",
  whatsapp: true,
})
assert(
  /^[A-Za-z0-9._-]+$/.test(vcardFileName(awkward)),
  "a name with quotes and line breaks still gives a file name that is safe in a header"
)
assert(
  buildVCard(awkward, SITE)
    .split("\r\n")
    .filter(Boolean)
    .every((line) => CARD_LINE.test(line)),
  "and its contact file has no line that isn't a card property: the line breaks did not split FN"
)

section("10. The title above the name, set in the admin")
assertEqual(
  DEFAULT_CARD_TITLE,
  "Persönliche Beratung",
  "without a title, the line every card showed before titles could be set"
)
assertEqual(
  cardEyebrow(MARTIN_WOLF),
  "Persönliche Beratung",
  "Martin's code card keeps Persönliche Beratung above his name"
)
assertEqual(
  cardEyebrow(CHRISTOPH_THOMANN),
  "Persönliche Beratung",
  "and so does Christoph's"
)
assertEqual(
  cardEyebrow(pirmin),
  "Persönliche Beratung",
  "an admin card without a title shows it too"
)
assertEqual(
  cardEyebrow(withRole),
  "Sales Director",
  "a card with a title shows the title instead"
)

const eva = {
  name: "Eva Muster",
  email: "eva@example.com",
  phone: "+3460000000",
  region: "Tirol, Österreich",
  whatsapp: true,
}
const evaWithTitle = cardFromRep("eva-muster", {
  ...eva,
  title: "  Vertriebs\nleiterin ",
})
assertEqual(
  evaWithTitle.role,
  "Vertriebs leiterin",
  "the admin's title becomes the card's role, whitespace and line breaks tidied"
)
const evaTitled = cardFromRep("eva-muster", { ...eva, title: "Vertriebsleiterin" })
assertEqual(
  cardEyebrow(evaTitled),
  "Vertriebsleiterin",
  "the title is the line above the name"
)
assert(
  buildVCard(evaTitled, SITE)
    .split("\r\n")
    .includes("TITLE:Vertriebsleiterin – Tirol\\, Österreich"),
  "the saved contact's title line carries the title, then the region"
)
assertEqual(
  cardDescription(evaTitled),
  "Digitale Visitenkarte von Eva Muster, Vertriebsleiterin Tirol bei InfinYtree: anrufen, eine E-Mail schreiben oder den Kontakt speichern.",
  "and the page description names it"
)
for (const [label, extra] of [
  ["no title at all (a backend before plugin 0.5.0)", {}],
  ["a null title", { title: null }],
  ["an empty title", { title: "" }],
  ["a blank title", { title: " \n " }],
] as const) {
  const card = cardFromRep("eva-muster", { ...eva, ...extra })
  assertDeepEqual(
    card,
    cardFromRep("eva-muster", eva),
    `${label}: the same card as one without a title`
  )
  assert(!("role" in card), `${label}: no role key at all`)
  assertEqual(
    cardEyebrow(card),
    "Persönliche Beratung",
    `${label}: Persönliche Beratung above the name`
  )
}
assertDeepEqual(
  cardFromRep("martin-wolf", {
    name: "Martin Wolf",
    email: "martin@infinytree.com",
    phone: "+43 664 8241498",
    title: null,
    region: "Tirol, Österreich",
    whatsapp: true,
  }),
  MARTIN_WOLF,
  "Martin's admin record with no title still gives exactly his code card"
)

// ===========================================================================
console.log(`\n${"─".repeat(40)}`)
console.log(`Passed: ${passed}  Failed: ${failed}`)
if (failed > 0) {
  console.error("SOME TESTS FAILED")
  process.exit(1)
} else {
  console.log("All tests passed.")
}
