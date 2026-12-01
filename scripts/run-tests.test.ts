/**
 * The runner behind `yarn test` (`scripts/run-tests.mjs`).
 *
 * Run:  npx tsx scripts/run-tests.test.ts
 *
 * The suite is plain tsx scripts with no framework, so the runner is what
 * turns "one script per file" into a single answer, and the one thing it must
 * never do is say "all green" while a script failed: three scripts once sat
 * red unnoticed for exactly that reason. So it is checked here against small
 * scripts written on the spot: a green one, a red one, a hung one, and paths
 * that hold nothing.
 */

import { spawnSync } from "node:child_process"
import fs from "node:fs"
import os from "node:os"
import path from "node:path"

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

const runner = path.join(__dirname, "run-tests.mjs")
const workDir = fs.mkdtempSync(path.join(os.tmpdir(), "run-tests-"))

const green = "console.log('  ✓ fine')\nconsole.log('Passed: 1  Failed: 0')\n"
const red = "console.log('  ✗ the broken check')\nprocess.exit(1)\n"
const hung = "setTimeout(() => {}, 60000)\n"

function write(relative: string, body: string) {
  const file = path.join(workDir, relative)
  fs.mkdirSync(path.dirname(file), { recursive: true })
  fs.writeFileSync(file, body)
  return file
}

function run(args: string[], env: Record<string, string> = {}) {
  const started = Date.now()
  const result = spawnSync(process.execPath, [runner, ...args], {
    encoding: "utf8",
    env: { ...process.env, ...env },
    timeout: 90000,
  })
  return {
    code: result.status,
    output: `${result.stdout}${result.stderr}`,
    seconds: (Date.now() - started) / 1000,
  }
}

console.log("\nEvery script green")

write("green/a.test.ts", green)
write("green/b.test.ts", green)
let result = run([path.join(workDir, "green")])
assert(result.code === 0, "the run succeeds")
assert(
  /Files: 2 +Passed: 2 +Failed: 0/.test(result.output),
  "and counts both files"
)
assert(result.output.includes("All test files passed"), "and says so")

console.log("\nOne script red among green ones")

write("mixed/ok.test.ts", green)
write("mixed/bad.test.ts", red)
result = run([path.join(workDir, "mixed")])
assert(result.code === 1, "the run fails")
assert(
  /Files: 2 +Passed: 1 +Failed: 1/.test(result.output),
  "and counts the red one"
)
assert(
  /SOME TEST FILES FAILED:[\s\S]*bad\.test\.ts/.test(result.output),
  "and names it in the closing list"
)
assert(
  result.output.includes("the broken check"),
  "and shows what the red script printed"
)
assert(
  /✓[^\n]*ok\.test\.ts/.test(result.output),
  "while the green one is still reported green"
)

console.log("\nNothing to run is a failure, not a pass")

fs.mkdirSync(path.join(workDir, "empty"))
result = run([path.join(workDir, "empty")])
assert(result.code === 1, "a folder with no test files fails")
assert(result.output.includes("No test files found"), "and says why")

result = run([path.join(workDir, "nowhere")])
assert(result.code === 1, "a path that does not exist fails")
assert(result.output.includes("nowhere"), "and names it")

console.log("\nA script that never ends")

write("hung/stuck.test.ts", hung)
result = run([path.join(workDir, "hung")], { RUN_TESTS_TIMEOUT_MS: "500" })
assert(result.code === 1, "is stopped and fails the run")
assert(result.output.includes("timed out"), "with the reason")
assert(
  result.seconds < 30,
  `rather than waited for (took ${result.seconds.toFixed(1)}s)`
)

console.log("\nWhich scripts and which tsx")

result = run([path.join(workDir, "mixed", "ok.test.ts")])
assert(
  result.code === 0 && /Files: 1 +Passed: 1 +Failed: 0/.test(result.output),
  "a file path runs just that file, not its red neighbour"
)

result = run([path.join(workDir, "green")], { PATH: "" })
assert(
  result.code === 0,
  "the project's own tsx is used: none is looked up on PATH or in an npx cache"
)

fs.rmSync(workDir, { recursive: true, force: true })

console.log(`\n${"─".repeat(40)}`)
console.log(`Passed: ${passed}  Failed: ${failed}`)
if (failed > 0) {
  console.error("SOME TESTS FAILED")
  process.exit(1)
} else {
  console.log("All tests passed.")
}
