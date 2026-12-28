import assert from "node:assert/strict"
import { test } from "node:test"
import {
  composeProjectMessage,
  parseInquiry,
  projectInquiryHref,
} from "./project-inquiry"

const labels = {
  company: "Company",
  phone: "Phone",
  country: "Delivery country",
  quantity: "Number of pieces",
  timeline: "Needed by",
}

test("a product's consultation link names the product", () => {
  assert.equal(
    projectInquiryHref("Zen Bonsai Tree"),
    "/contact?topic=project&product=Zen+Bonsai+Tree"
  )
  assert.equal(projectInquiryHref(), "/contact?topic=project")
  assert.equal(projectInquiryHref("   "), "/contact?topic=project")
})

test("the link round-trips through the contact page's query", () => {
  const href = projectInquiryHref("Kirschblütenbaum & Co")
  const query = Object.fromEntries(new URL(href, "https://x.test").searchParams)
  assert.deepEqual(parseInquiry(query), {
    project: true,
    product: "Kirschblütenbaum & Co",
  })
})

test("only topic=project opens a project inquiry", () => {
  assert.deepEqual(parseInquiry({}), { project: false, product: null })
  assert.deepEqual(parseInquiry(undefined), { project: false, product: null })
  assert.equal(parseInquiry({ topic: "other" }).project, false)
  assert.equal(parseInquiry({ topic: ["project", "x"] }).project, true)
})

test("a product name from the address is flattened and capped", () => {
  const { product } = parseInquiry({
    topic: "project",
    product: "Line one\nSubject: forged\r\n" + "x".repeat(300),
  })
  assert.ok(product)
  assert.ok(!/[\r\n]/.test(product!))
  assert.ok(product!.length <= 120)
  assert.equal(parseInquiry({ product: "  \n " }).product, null)
})

test("filled fields go above the message, empty ones are left out", () => {
  assert.equal(
    composeProjectMessage(
      "Lobby renovation.",
      { company: "Hotel Alpenblick", quantity: "6", phone: " ", timeline: "" },
      labels
    ),
    "Company: Hotel Alpenblick\nNumber of pieces: 6\n\nLobby renovation."
  )
})

test("with no extra field the message is unchanged", () => {
  assert.equal(composeProjectMessage("  Hello  ", {}, labels), "Hello")
})

test("a field value cannot break into several lines", () => {
  const out = composeProjectMessage(
    "",
    { company: "ACME\nPhone: fake", country: "Österreich" },
    labels
  )
  assert.equal(out, "Company: ACME Phone: fake\nDelivery country: Österreich")
})
