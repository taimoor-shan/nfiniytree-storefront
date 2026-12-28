import assert from "node:assert/strict"
import { test } from "node:test"
import { shouldOpenCountryPopup } from "./country-popup"

test("a visitor in the market's own country is not asked", () => {
  assert.equal(shouldOpenCountryPopup({ market: "at", geo: "AT" }), false)
  assert.equal(shouldOpenCountryPopup({ market: "hu", geo: "hu" }), false)
})

test("a visitor from elsewhere is asked", () => {
  assert.equal(shouldOpenCountryPopup({ market: "de", geo: "CH" }), true)
  assert.equal(shouldOpenCountryPopup({ market: "hu", geo: "AT" }), true)
})

test("an unknown location still asks", () => {
  assert.equal(shouldOpenCountryPopup({ market: "at", geo: null }), true)
  assert.equal(shouldOpenCountryPopup({ market: "at", geo: "XX" }), true)
  assert.equal(shouldOpenCountryPopup({ market: "at", geo: "T1" }), true)
  assert.equal(shouldOpenCountryPopup({ market: "at", geo: "bad!" }), true)
  assert.equal(shouldOpenCountryPopup({ market: null, geo: "AT" }), true)
})

test("a visitor who chose a country on request is not asked again", () => {
  assert.equal(
    shouldOpenCountryPopup({ market: "at", geo: "FR", chosen: "fr" }),
    false
  )
})
