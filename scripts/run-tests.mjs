/**
 * `yarn test`: runs every `*.test.ts` under `src/` and `scripts/`, one tsx
 * process per file, and answers with one exit code.
 *
 *   yarn test                                 the whole suite
 *   yarn test src/lib/util/money.test.ts      one file (or a folder)
 *
 * The tests are plain tsx scripts with no framework: a script passes when it
 * exits 0. This only schedules them. A script's output is kept and printed
 * after the list when it failed, and the run never reports green while a
 * script failed, nor when it found nothing to run.
 *
 * It uses the project's own tsx (the version pinned in package.json), never a
 * `tsx` found on PATH or in an npx cache: old copies of tsx break two of
 * these scripts (CLAUDE.md, "Promotion codes").
 *
 * RUN_TESTS_TIMEOUT_MS: how long one script may run before it is stopped and
 * counted as failed (default 120000).
 */

import { spawn } from "node:child_process"
import fs from "node:fs"
import { createRequire } from "node:module"
import os from "node:os"
import path from "node:path"
import { fileURLToPath } from "node:url"

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..")
const timeoutMs = Number(process.env.RUN_TESTS_TIMEOUT_MS) || 120000
const workers = Math.max(
  1,
  Math.min(8, os.availableParallelism?.() ?? os.cpus().length)
)
const skippedFolders = new Set(["node_modules", ".next", ".git", ".yarn"])

const display = (file) => {
  const relative = path.relative(process.cwd(), file)
  return relative.startsWith("..") ? file : relative
}

function collect(target, found) {
  if (fs.statSync(target).isDirectory()) {
    for (const entry of fs.readdirSync(target, { withFileTypes: true })) {
      const child = path.join(target, entry.name)
      if (entry.isDirectory()) {
        if (!skippedFolders.has(entry.name)) collect(child, found)
      } else if (entry.name.endsWith(".test.ts")) {
        found.push(child)
      }
    }
  } else {
    // a file named on the command line runs as given
    found.push(target)
  }
}

function runOne(tsxCli, file) {
  return new Promise((resolve) => {
    const started = Date.now()
    const seconds = () => (Date.now() - started) / 1000
    const child = spawn(process.execPath, [tsxCli, file], {
      cwd: root,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    })
    let output = ""
    let timedOut = false
    let killTimer
    child.stdout.setEncoding("utf8")
    child.stderr.setEncoding("utf8")
    child.stdout.on("data", (chunk) => (output += chunk))
    child.stderr.on("data", (chunk) => (output += chunk))

    const timer = setTimeout(() => {
      timedOut = true
      child.kill("SIGTERM")
      killTimer = setTimeout(() => child.kill("SIGKILL"), 2000)
    }, timeoutMs)

    child.on("error", (error) => {
      clearTimeout(timer)
      resolve({
        file,
        ok: false,
        reason: `could not start: ${error.message}`,
        output,
        seconds: seconds(),
      })
    })
    child.on("close", (code, signal) => {
      clearTimeout(timer)
      clearTimeout(killTimer)
      const base = { file, output, seconds: seconds() }
      if (timedOut) {
        resolve({
          ...base,
          ok: false,
          reason: `timed out after ${timeoutMs / 1000}s`,
        })
      } else if (code === 0) {
        resolve({ ...base, ok: true })
      } else {
        resolve({
          ...base,
          ok: false,
          reason: signal ? `killed by ${signal}` : `exit ${code}`,
        })
      }
    })
  })
}

async function main() {
  let tsxCli
  try {
    tsxCli = createRequire(import.meta.url).resolve("tsx/cli")
  } catch {
    console.error("tsx is not installed here: run `yarn install` first.")
    process.exitCode = 1
    return
  }

  const args = process.argv.slice(2)
  const targets = args.length
    ? args.map((arg) => path.resolve(arg))
    : ["src", "scripts"].map((folder) => path.join(root, folder))

  const found = []
  for (const target of targets) {
    if (!fs.existsSync(target)) {
      console.error(`Not found: ${display(target)}`)
      process.exitCode = 1
      return
    }
    collect(target, found)
  }
  const files = [...new Set(found)].sort()
  if (files.length === 0) {
    console.error(`No test files found in: ${targets.map(display).join(", ")}`)
    process.exitCode = 1
    return
  }

  const results = []
  let next = 0
  const worker = async () => {
    while (next < files.length) {
      const result = await runOne(tsxCli, files[next++])
      results.push(result)
      const mark = result.ok ? "✓" : "✗"
      const detail = result.ok ? "" : `${result.reason}, `
      const took = `${result.seconds.toFixed(1)}s`
      console.log(`  ${mark} ${display(result.file)} (${detail}${took})`)
    }
  }
  await Promise.all(
    Array.from({ length: Math.min(workers, files.length) }, worker)
  )

  const failures = results
    .filter((result) => !result.ok)
    .sort((a, b) => (a.file < b.file ? -1 : 1))
  for (const result of failures) {
    console.log(`\n──── ${display(result.file)} (${result.reason}) ────`)
    console.log(result.output.trimEnd())
  }

  const passedCount = results.length - failures.length
  console.log(`\n${"─".repeat(40)}`)
  console.log(
    `Files: ${results.length}  Passed: ${passedCount}  Failed: ${failures.length}`
  )
  if (failures.length > 0) {
    console.log("SOME TEST FILES FAILED:")
    for (const result of failures) {
      console.log(`  ${display(result.file)} (${result.reason})`)
    }
    process.exitCode = 1
  } else {
    console.log("All test files passed.")
  }
}

main().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
