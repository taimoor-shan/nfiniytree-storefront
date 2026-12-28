import assert from "node:assert/strict"
import test from "node:test"

import { isCountryCode } from "./country-code"

test("only two letters are a country", () => {
  assert.ok(isCountryCode("de"))
  assert.ok(isCountryCode("HU"))
  for (const path of ["wp-login.php", "ads.txt", "en-llms.txt", "de-de", ""]) {
    assert.ok(!isCountryCode(path), path)
  }
})
