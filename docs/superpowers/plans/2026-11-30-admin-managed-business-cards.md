# Admin-managed business cards Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.
> This session runs it inline with executing-plans: the owner did not ask for subagents.

**Goal:** A sales rep's business card (`/team/<address>` and its contact file) and a `/team` page listing every card are made and edited in the shop admin, while Martin's and Christoph's printed addresses never stop answering.

**Architecture:** The plugin's `sales_rep` gets four card columns, an admin box on the rep's page and two public read routes (`/sales-cards/:slug`, `/sales-cards`) that always answer 200. The storefront asks those routes on every visit and renders the card with the template it already has; `/team/:slug.vcf` is served through a rewrite so the printed contact-file address stays. The two code cards stay untouched until the owner has entered them in the admin and asks for the move.

**Tech Stack:** Medusa 2 plugin (TypeScript, zod, MikroORM migration, `@medusajs/ui` admin, jest with `@swc/jest`); Next.js 16.2 App Router storefront (Turbopack), `npx tsx` tiny-harness tests.

**Spec:** [docs/superpowers/specs/2026-11-30-admin-managed-business-cards-design.md](../specs/2026-11-30-admin-managed-business-cards-design.md). Read it first; this plan implements it.

## Repos, branches, rules of the road

- Plugin: `medusa-plugin-sales-commission` (a sibling checkout of this repository), on `master` and clean. Work goes on a new branch `feat/business-cards` made from `feat/client-referrals` (0.3.0, what the backend runs).
- Storefront: this repository, on `master`, clean but for the spec and this plan (untracked, they come along). Work goes on `feat/admin-managed-business-cards`.
- Backend: `.../infiniytree-backend` (really spelled `infiniytree`). Only its `CLAUDE.md` changes (Task B5). Nothing is vendored or released.
- **No commits, pushes, tags or releases.** The owner asked for none; the owner releases. Each task ends by naming its changed files with `git status --short` in its repo. The version stays 0.3.0 (`npm version minor` at release makes it 0.4.0).
- Database: module tests run against the local Postgres (`localhost`, from the plugin's `.env`), which creates and drops its own temporary databases. Never run a migration on any other database; the dev database `medusa_plugin_sales_commission` is not touched.
- Servers: the storefront dev server is started with `preview_start` `{name: "storefront"}` only. Scratch servers are stopped by exact process ID, never `pkill -f`.
- Typecheck: both repos have unrelated old type errors, so filter `tsc` output to the files a task touches. Plugin: `npx tsc --noEmit -p . 2>&1 | grep -E '<paths>'`. Storefront: the same with `npx tsc --noEmit`.
- Tests: plugin `npm run test:unit -- <file>`; DB-backed `set -a; . ./.env; set +a; npm run test:integration:modules -- <file>` (do not print the file). Storefront `TSX=~/.npm/_npx/cbe63b3ffc4dec92/node_modules/.bin/tsx; $TSX <file>`.

## Global Constraints

- Address (`card_slug`): `^[a-z0-9]+(-[a-z0-9]+)*$`, 3 to 60 characters, stored lowercase, looked up ignoring case. Unique among reps that are not deleted (partial unique index like `client_link_code`).
- Phone, checked only when a request switches the card on (off to on): empty is allowed; otherwise after removing spaces, dashes and round brackets, with a leading `00` read as `+`, it must match `^\+\d{8,15}$`. Editing or switching off is never blocked.
- Error codes, thrown as `MedusaError(MedusaError.Types.INVALID_DATA, <readable English message>, <code>)`: `address_invalid` (also for switching on without an address), `address_taken`, `phone_not_international`.
- Live card: `card_enabled` and `is_active` and a `card_slug`, rep not deleted. Admin reasons when not live: `off`, `rep_inactive`, `no_address` (in that order of precedence).
- Defaults: `card_enabled` false, `card_slug` null, `card_region` null, `card_whatsapp` true.
- Public routes, both `Cache-Control: no-store` and HTTP 200 always: `GET /sales-cards/:slug` answers `{ card: null }` or `{ card: { name, email, phone, region, whatsapp } }`, exactly those five keys; `GET /sales-cards` answers `{ cards: [{ slug, name, region }] }`, live cards sorted by name (case-insensitive), exactly three keys.
- Admin API: `GET`/`POST /admin/sales-reps/:id/card`, body and answer `{ card: { enabled, slug, region, whatsapp, url, live, reason } }`; `url` is `<storefront_url without trailing slashes>/team/<slug>` or null.
- Storefront: German, `de-AT` locale header from the proxy, `noindex`, outside the markets. Backend calls go through `serverBackendUrl()` with `cache: "no-store"` and a 2500 ms timeout. A malformed address (after lowercasing) is a 404 with no backend call.
- Existing addresses never change: `/team/martin-wolf`, `/team/martin-wolf.vcf`, `/team/christoph-thomann`, `/team/christoph-thomann.vcf` keep answering from their code files, which this build does not edit. `vcardPath` stays `/team/<slug>.vcf`.
- Organisation `InfinYtree`; vCard 3.0 with CRLF; the word "undefined" never appears in a page, description or contact file.
- The owner's hand-edited card template keeps its look: the only template changes are the optional rows (Task B3), and the legacy pages' markup must come out byte-identical to the baseline of Task B0.
- Admin UI is English only; the card, `/team` and their notices are German.

## Review Focus

Failure modes the spec implies that no single requirement spells out, most likely first. Each has a test in the task named.

1. A live card whose rep's phone was later edited to a non-international format (the existing Edit does not check it): the page shows no call or WhatsApp button and the contact file no `TEL` line, never a broken `tel:` or `wa.me` link (B1; A4 for the switch-on rule).
2. Empty region, a one-word name, or a name with quotes, umlauts or line breaks: no "undefined", no stray separator or empty parentheses, a file name and header that are ASCII-safe (B1).
3. Hostile or oddly cased addresses (`Pirmin-Troger`, `ab`, a 61-character one, `pirmin troger`, `..%2f`): valid shapes match ignoring case, malformed ones are a 404 with no backend call (A1, B2, B3).
4. Backend failure shapes: timeout, 500, 404 from an older backend without the routes, HTML instead of JSON, JSON of the wrong shape: the card page and `/team` show the German notice, the contact file answers 503, never a stack trace, and "no such card" (`{ card: null }`) stays a 404 (B2, B3, B4).
5. A card that must not be public: off, rep inactive, rep deleted, address cleared while on; and a deleted rep's address can be given to someone else (A2, A3).

## Files

| Where | File | Responsibility |
|---|---|---|
| plugin | `src/lib/business-card.ts` | pure rules: address, phone, status, public shapes |
| plugin | `src/utils/business-cards.ts` | DB-facing: live lookup, list, update, restore, admin view |
| plugin | `src/api/sales-cards/route.ts`, `[slug]/route.ts` | public routes |
| plugin | `src/api/admin/sales-reps/[id]/card/route.ts`, `validators.ts`, `src/api/middlewares.ts` | admin API |
| plugin | `src/workflows/update-sales-rep-card.ts`, `steps/update-sales-rep-card.ts`, `index.ts` | workflow with compensation |
| plugin | `src/modules/.../models/sales-rep.ts`, `migrations/*`, snapshot | columns and index |
| plugin | `src/admin/lib/card-address.ts`, `components/card-section.tsx`, `lib/types.ts`, `routes/sales-reps/[id]/page.tsx` | admin box |
| storefront | `src/lib/team/business-card.ts`, `card-path.ts` | card model, vCard, address and path rules |
| storefront | `src/lib/data/team-card.ts` | the two backend lookups |
| storefront | `src/app/team/[slug]/page.tsx`, `contact.vcf/route.ts`, `src/app/team/page.tsx` | pages and contact file |
| storefront | `src/modules/team/templates/{styles.ts,notice,team-directory,business-card}` | shared styles, notice, directory, card |
| storefront | `src/proxy.ts`, `next.config.js` | `/team` branch, `.vcf` rewrite |

---

## Part A: the plugin

### Task A1: Card rules

**Files:**
- Create: `src/lib/business-card.ts`
- Test: `src/lib/__tests__/business-card.unit.spec.ts`

**Interfaces:**
- Produces:
  - `CARD_SLUG_MIN = 3`, `CARD_SLUG_MAX = 60`
  - `normalizeCardSlug(value: unknown): string | null` (trim, lowercase, rule above; null when not a string or not valid)
  - `normalizeCardPhone(value: string | null | undefined): string | null` (`"+436648241498"`, or null when not international or empty)
  - `type CardReason = "off" | "rep_inactive" | "no_address"`; `cardStatus(rep: { card_enabled: boolean; is_active: boolean; card_slug: string | null }): { live: boolean; reason: CardReason | null }`
  - `cardRegion(value: string | null | undefined): string | null` (trimmed, inner whitespace collapsed, empty becomes null)
  - `type PublicCard = { name: string; email: string; phone: string | null; region: string | null; whatsapp: boolean }`; `publicCard(rep: { name: string; email: string; phone?: string | null; card_region?: string | null; card_whatsapp: boolean }): PublicCard` (phone as typed, trimmed; builds a new object so extra fields on `rep` cannot leak)
  - `type ListedCard = { slug: string; name: string; region: string | null }`; `listedCard(rep: { name: string; card_slug: string; card_region?: string | null }): ListedCard`
  - `cardUrl(storefrontUrl: string | null | undefined, slug: string | null | undefined): string | null`

- [ ] **Step 1: Branch and baseline.** In the plugin repo: `git switch -c feat/business-cards feat/client-referrals`, then `npm run test:unit` and note the passing count.
- [ ] **Step 2: Write the failing tests** in `business-card.unit.spec.ts`:
  - `normalizeCardSlug` returns `"pirmin-troger"` for `"pirmin-troger"`, `"Pirmin-Troger"` and `" pirmin-troger "`; accepts `"a1b"` and a 60-character slug; returns null for `"ab"`, a 61-character slug, `"pirmin--troger"`, `"-pirmin"`, `"pirmin-"`, `"pirmin troger"`, `"pirmin.troger"`, `"pirmin/troger"`, `"pirmin_troger"`, `"pïrmin"`, `""`, `"  "`, `null`, `undefined`, `42`.
  - `normalizeCardPhone`: `"+43 664 8241498"`, `"0043 664 8241498"` and `"+43 (664) 824-1498"` give `"+436648241498"`; `"+3460000000"` is valid (10 digits; the format check cannot know it is one short for Spain); 8 digits after `+` and 15 digits are valid; null for `"0664 8241498"`, 7 digits, 16 digits, `"+43 664 82x1498"`, `""`, `null`.
  - `cardStatus`: `{false,true,"x"}` is off; `{true,false,"x"}` is rep_inactive; `{true,true,null}` is no_address; `{true,true,"x"}` is live with reason null; `{false,false,null}` is off.
  - `cardRegion`: `"Tirol, Österreich"` unchanged; `"  Sales   Europe "` is `"Sales Europe"`; `""`, `"  "`, `null` give null.
  - `publicCard` of a rep that also has `id`, `notes`, `payout_currency_code`, `client_link_code`, `auth_identity_id`, `card_slug` has exactly the keys `email, name, phone, region, whatsapp`; `listedCard` exactly `name, region, slug`.
  - `cardUrl("https://infinytree.com/", "pirmin-troger")` is `"https://infinytree.com/team/pirmin-troger"`; null without a base or without a slug.
- [ ] **Step 3: Run** `npm run test:unit -- src/lib/__tests__/business-card.unit.spec.ts`. Expected: FAIL, module not found.
- [ ] **Step 4: Implement** the functions above in `src/lib/business-card.ts`; document each rule in a comment in the style of `src/lib/client-link.ts`.
- [ ] **Step 5: Run** the same command. Expected: PASS.

### Task A2: Columns, index and migration

**Files:**
- Modify: `src/modules/sales-commission/models/sales-rep.ts`
- Create: `src/modules/sales-commission/migrations/Migration<timestamp>.ts`; modify `.snapshot-medusa-sales-commission.json`
- Test: `src/modules/sales-commission/__tests__/service.spec.ts` (new `describe("business card columns", ...)` inside the existing suite)

**Interfaces:**
- Produces on the `sales_rep` model: `card_enabled: boolean` (default false), `card_slug: text null`, `card_region: text null`, `card_whatsapp: boolean` (default true), and `{ on: ["card_slug"], unique: true, where: "card_slug IS NOT NULL AND deleted_at IS NULL" }` in `.indexes([...])`.

- [ ] **Step 1: Write the failing tests** (local DB command in the rules above): a new rep has `card_enabled` false, `card_slug` null, `card_region` null, `card_whatsapp` true; two reps with the same `card_slug` reject on the second; two reps with null slugs are fine; after `softDeleteSalesReps(first.id)` another rep can take the same slug.
- [ ] **Step 2: Run** the file. Expected: FAIL (columns unknown).
- [ ] **Step 3: Add the four columns and the index** to `sales-rep.ts` with a doc comment each, beside `client_link_code`.
- [ ] **Step 4: Migration.** Try `npx medusa plugin:db:generate`; if it needs something that is not there, write `Migration<timestamp>.ts` by hand in the style of `Migration20261016174608.ts` and add the four columns and the index to the `sales_rep` table of the snapshot. It must be additive only: `alter table if exists "sales_rep" add column if not exists ...` for the four columns (`boolean not null default false`, `text null`, `text null`, `boolean not null default true`), `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_sales_rep_card_slug_unique" ON "sales_rep" ("card_slug") WHERE card_slug IS NOT NULL AND deleted_at IS NULL;`, and a `down` that drops the index and the columns.
- [ ] **Step 5: Prove the SQL** on a throwaway local database, not the dev one: `createdb card_migration_check`, create `sales_rep(id text primary key, deleted_at timestamptz null)`, run the `up` statements, check the defaults, check that a duplicate slug fails and a duplicate on a row with `deleted_at` set does not, run `down`, `dropdb card_migration_check`.
- [ ] **Step 6: Run** the module tests. Expected: PASS.

### Task A3: Live lookups and public routes

**Files:**
- Create: `src/utils/business-cards.ts`, `src/api/sales-cards/route.ts`, `src/api/sales-cards/[slug]/route.ts`
- Test: `src/modules/sales-commission/__tests__/service.spec.ts` (`describe("live cards", ...)`), `src/api/sales-cards/__tests__/routes.unit.spec.ts`

**Interfaces:**
- Consumes: A1 (`normalizeCardSlug`, `publicCard`, `listedCard`, `PublicCard`, `ListedCard`), the module service.
- Produces: `findLiveCard(service: SalesCommissionModuleService, slug: unknown): Promise<PublicCard | null>`; `listLiveCards(service: SalesCommissionModuleService): Promise<ListedCard[]>`; route handlers `GET(req: MedusaRequest, res: MedusaResponse)` in both route files.

- [ ] **Step 1: Write the failing DB tests:** `findLiveCard` returns exactly the five keys for an enabled, active rep with an address, and finds it for `"PIRMIN-TROGER"`; it returns null for an unknown address, a card that is off, an inactive rep, a soft-deleted rep, `"ab"`, `"a.b"`, `null` and `42`. `listLiveCards` returns only live cards, three keys each, sorted case-insensitively (reps named `zoe`, `Anna`, `Martin` come out Anna, Martin, zoe), and `[]` when there are none.
- [ ] **Step 2: Write the failing route tests** with fakes (`req.scope.resolve` returns a fake service whose `listSalesReps` returns canned rows; `res` records `setHeader`, `json` and `status`): both routes set `Cache-Control: no-store`, call `json` once and never call `status`; `/sales-cards/:slug` with no rows answers `{ card: null }`; `/sales-cards` with no rows answers `{ cards: [] }`.
- [ ] **Step 3: Run** both. Expected: FAIL.
- [ ] **Step 4: Implement the loaders.** `findLiveCard` normalizes the slug first (null answers null without a query), then `service.listSalesReps({ card_slug, card_enabled: true, is_active: true }, { take: 1 })`. `listLiveCards` filters `{ card_enabled: true, is_active: true, card_slug: { $ne: null } }` and sorts in code with `localeCompare(b.name, "de", { sensitivity: "base" })`.
- [ ] **Step 5: Implement the routes** on the model of `src/api/sales-links/[code]/route.ts`: resolve `SALES_COMMISSION_MODULE`, set the header, answer with `res.json`. Unlike that route, never throw a not-found: the answer is `{ card: null }`.
- [ ] **Step 6: Run** both. Expected: PASS.

### Task A4: Admin API

**Files:**
- Modify: `src/utils/business-cards.ts`, `src/api/admin/sales-reps/validators.ts`, `src/api/middlewares.ts`, `src/workflows/index.ts`
- Create: `src/workflows/steps/update-sales-rep-card.ts`, `src/workflows/update-sales-rep-card.ts`, `src/api/admin/sales-reps/[id]/card/route.ts`
- Test: `service.spec.ts` (`describe("card updates", ...)`), `src/api/admin/sales-reps/__tests__/card-validator.unit.spec.ts`

**Interfaces:**
- Consumes: A1, A3.
- Produces (in `src/utils/business-cards.ts`):
  - `type CardUpdate = { id: string; enabled?: boolean; slug?: string | null; region?: string | null; whatsapp?: boolean }`
  - `type CardSnapshot = { id: string; card_enabled: boolean; card_slug: string | null; card_region: string | null; card_whatsapp: boolean }`
  - `applyCardUpdate(service, input: CardUpdate): Promise<CardSnapshot>` (validates, saves, returns the values before)
  - `restoreCard(service, previous: CardSnapshot): Promise<void>`
  - `type AdminCard = { enabled: boolean; slug: string | null; region: string | null; whatsapp: boolean; url: string | null; live: boolean; reason: CardReason | null }`; `loadAdminCard(container: MedusaContainer, repId: string): Promise<AdminCard>` (404 for a missing rep; `url` from `service.getOptions().storefront_url`)
- Produces: `AdminUpdateSalesRepCard` zod schema and type: `enabled` boolean optional, `slug` string trimmed max 200 nullish, `region` string trimmed max 120 nullish, `whatsapp` boolean optional; `updateSalesRepCardWorkflow`.

- [ ] **Step 1: Write the failing DB tests for `applyCardUpdate`:** switching on without an address rejects with code `address_invalid`; so does `"Pi.rmin"`; an address another rep has rejects with `address_taken`, while a rep saving their own address again passes; `"Pirmin-Troger"` is saved as `"pirmin-troger"` and `""` clears the address to null; switching on with phone `"0664 1234567"` rejects with `phone_not_international`, with no phone or `"+43 664 8241498"` it passes; saving a region on a card that is already on does not check the phone (Review Focus 1); switching off is never blocked, even with a bad phone and no address; region `"  Tirol,  Österreich "` is saved as `"Tirol, Österreich"` and `""` as null; `restoreCard` puts the four values back; the returned snapshot holds the values before. Assert codes with `rejects.toMatchObject({ code: "address_taken" })`.
- [ ] **Step 2: Write the failing validator tests:** empty body parses; `{ enabled: true, slug: " pirmin-troger ", region: "Sales Europe", whatsapp: false }` parses with the slug trimmed; `{ enabled: "yes" }` and a 121-character region fail.
- [ ] **Step 3: Run** both. Expected: FAIL.
- [ ] **Step 4: Implement `applyCardUpdate`.** Merge the input over the rep's current values; the slug goes through `normalizeCardSlug` when non-empty (invalid is `address_invalid`, empty becomes null); a taken slug is checked with `listSalesReps({ card_slug }, { take: 1, select: ["id"] })`, other id means `address_taken`; the switch-on checks (address present, phone through `normalizeCardPhone` when the rep has a phone) run only when `input.enabled === true` and the rep's card was off. Save only the provided fields with `service.updateSalesReps`. Messages in plain English for the admin's toast, e.g. "Set an address before switching the card on".
- [ ] **Step 5: Implement `loadAdminCard`, the validator, the step** (`createStep` whose body calls `applyCardUpdate` and returns `StepResponse(result, previous)`, with a compensation calling `restoreCard`), **the workflow** `update-sales-rep-card` (as `update-sales-rep.ts`), the `export *` line in `src/workflows/index.ts`, **the route** (`GET` answers `{ card: await loadAdminCard(req.scope, req.params.id) }`; `POST` runs the workflow with `{ id: req.params.id, ...req.validatedBody }` then answers the same) and **the middleware entry** `{ matcher: "/admin/sales-reps/:id/card", method: "POST", middlewares: [validateAndTransformBody(AdminUpdateSalesRepCard)] }`.
- [ ] **Step 6: Run** both. Expected: PASS. Typecheck the touched files.

### Task A5: Admin box

**Files:**
- Create: `src/admin/lib/card-address.ts`, `src/admin/components/card-section.tsx`
- Modify: `src/admin/lib/types.ts`, `src/admin/routes/sales-reps/[id]/page.tsx`
- Test: `src/admin/lib/__tests__/card-address.unit.spec.ts`

**Interfaces:**
- Consumes: `GET`/`POST /admin/sales-reps/:id/card`, `sdk`, `errorMessage`.
- Produces: `suggestCardAddress(name: string): string` (lowercase, German umlauts as `ae oe ue` and `ß` as `ss`, other accents dropped, anything else becomes a hyphen, words joined with single hyphens, trimmed; non-Latin names give `""`); `cardAddressError(value: string): string | null` (null for empty or valid; otherwise a short English sentence); types `AdminCard`, `CardReason` in `types.ts`; `CardSection({ rep }: { rep: SalesRep })`.

- [ ] **Step 1: Write the failing tests:** `suggestCardAddress("Pirmin Troger")` is `"pirmin-troger"`; `"Christoph Thomann"`, `"  Martin   Wolf "` as expected; `"Anna-Maria Müller"` is `"anna-maria-mueller"`; `"Zoë O'Brien"` is `"zoe-obrien"`; `"Dr. Ana Kovács"` is `"dr-ana-kovacs"`; `""` and `"李"` give `""`. `cardAddressError` is null for `""` and `"pirmin-troger"`, non-null for `"ab"`, `"Pirmin Troger"`, `"a--b"`, and agrees with `normalizeCardSlug` from the server rules over a table of 12 examples (import both in the spec).
- [ ] **Step 2: Run** `npm run test:unit -- src/admin/lib/__tests__/card-address.unit.spec.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** `card-address.ts` (comment that the rule mirrors `src/lib/business-card.ts`) and the types.
- [ ] **Step 4: Run.** Expected: PASS.
- [ ] **Step 5: Build `card-section.tsx`** on the model of `client-link-section.tsx` and the drawer of `profile-section.tsx`: heading "Business card" with an On/Off badge (On only when `live`; Off otherwise, with the reason as a sentence: "Switched off", "The rep is deactivated", "No address set"); rows for address (a link to `url` opening a new tab, with a Copy button, or, with an address but no `url`, the sentence that `STOREFRONT_PUBLIC_URL` isn't set and the page is `/team/<slug>` on the shop), region and WhatsApp; an Edit drawer with a switch, an address input (the shop's address as a prefix, the suggestion as placeholder and a "Use suggestion" button, `cardAddressError` as inline error, and, when the rep already has an address and the input differs, the warning "Changing the address breaks every printed QR code and shared link to /team/<old>"), a region input with the hint "Places separated by commas, e.g. Tirol, Österreich", a WhatsApp switch, and the note that the card shows the rep's name, email and phone to anyone with the link. Save posts `{ enabled, slug: slug || null, region: region || null, whatsapp }`, invalidates its query, toasts success, and toasts `errorMessage(error)` on failure.
- [ ] **Step 6: Wire it** into `routes/sales-reps/[id]/page.tsx` in the right column directly under `ClientLinkSection`.
- [ ] **Step 7: Check:** `npm run build` succeeds (it compiles the admin too) and the typecheck filter on `src/admin` shows nothing new.

### Task A6: Plugin docs and full check

**Files:** Modify `README.md`.

- [ ] **Step 1: README.** Add a row to the Admin API table for `GET, POST /admin/sales-reps/:id/card`; an Admin UI bullet for the Business card box; a "Business cards" section: what a card shows and to whom, the address and phone rules with the three error codes, the two public routes and their five/three-field answers (always 200, never cached, "no card" is `null`), that the storefront reads them server-side at `MEDUSA_BACKEND_URL`, and that a release with this change needs `db:migrate`.
- [ ] **Step 2: Full run:** `npm run test:unit`, the DB-backed `service.spec.ts`, `npm run build`. Expected: all pass, the unit count is the baseline plus the new tests.
- [ ] **Step 3:** `git status --short` in the plugin; the list is only the files named in Part A. Leave everything uncommitted.

---

## Part B: the storefront

### Task B0: Branch and baseline of today's pages

**Files:** none in the repo. Scratch files go in the scratchpad `baseline/` folder.

- [ ] **Step 1:** `git switch -c feat/admin-managed-business-cards` in the storefront.
- [ ] **Step 2:** Start the dev server with `preview_start` `{name: "storefront"}` (port 8000). Write a scratch script `pagetext.mjs` (scratchpad) that prints, for a URL, the `<head>` metadata that matters (title, description, canonical, robots, og and twitter tags) and the exact `<main ...>...</main>` markup.
- [ ] **Step 3:** Save the script's output for `/team/martin-wolf` and `/team/christoph-thomann`, and the raw bytes and `Content-Type` and `Content-Disposition` of `/team/martin-wolf.vcf` and `/team/christoph-thomann.vcf`, into `baseline/`. Leave the server running for later tasks.

### Task B1: The card model

**Files:**
- Modify: `src/lib/team/business-card.ts`
- Test: `src/lib/team/business-card.test.ts`

**Interfaces:**
- Produces:
  - `BusinessCard` gains `whatsapp: boolean`; `phone?: string` and `phoneDisplay?: string` become optional; `MARTIN_WOLF` and `CHRISTOPH_THOMANN` get `whatsapp: true` and are otherwise unchanged
  - `type TeamCardPayload = { name: string; email: string; phone: string | null; region: string | null; whatsapp: boolean }`
  - `normalizePhone(value: string | null | undefined): string | undefined` (same rule as the plugin's `normalizeCardPhone`)
  - `cardFromRep(slug: string, payload: TeamCardPayload): BusinessCard`: whitespace collapsed; the name splits at its last space into `firstName` and `lastName` (one word: all first name, last name `""`); `region` splits on commas into trimmed non-empty `place`; `phone` is the cleaned number and `phoneDisplay` the number as typed, both left out when the number is not international; organisation `InfinYtree`
  - `fullName` joins the non-empty names; `telHref` and `whatsappHref` return `string | null` (null without a phone; `whatsappHref` also null when `whatsapp` is false); `cardDescription` copes with no place and leaves out "anrufen, " without a phone; `cardTitle` unchanged; `vcardFileName` is ASCII-only (accents dropped, anything outside letters, digits, `.`, `_`, `-` becomes `_`, empty parts skipped); `buildVCard` leaves out `TITLE` when the title is empty and `TEL` without a phone; `vcardPath`, `pagePath` unchanged.

- [ ] **Step 1: Extend the test file** (tiny harness):
  - Update the existing assertions for the optional types; section 1 and 4 expectations for Martin and Christoph stay exactly as they are.
  - New section "cardFromRep": built from Martin's data (`"Martin Wolf"`, `"martin@infinytree.com"`, `"+43 664 8241498"`, `"Tirol, Österreich"`, whatsapp true) it deep-equals `MARTIN_WOLF`, and its `buildVCard` bytes equal Martin's code card's; the same for Christoph (`"Österreich"`, `"+43 664 3079229"`). Pirmin (`"Pirmin Troger"`, `"+3460000000"`, `"Sales Europe"`) gives description `"Digitale Visitenkarte von Pirmin Troger bei InfinYtree (Sales Europe): anrufen, eine E-Mail schreiben oder den Kontakt speichern."` and the vCard lines `N:Troger;Pirmin;;;`, `FN:Pirmin Troger`, `TITLE:Sales Europe`, `TEL;TYPE=WORK,CELL:+3460000000`.
  - Review Focus 1: phone `"0664 1234567"` and phone null both give no `phone`, `telHref` null, `whatsappHref` null, a vCard without `TEL`, a description without "anrufen"; whatsapp false with a good phone gives `telHref` set and `whatsappHref` null.
  - Review Focus 2: region null, `""` and `" , "` give no `TITLE` line, no `()` and no "undefined" in description or vCard; one-word name `"Madonna"` gives `N:;Madonna;;;`, `FN:Madonna`, file name `Madonna_InfinYtree.vcf`; `"Zoë O'Brien-Müller"` gives `Zoe_O_Brien-Muller_InfinYtree.vcf`; a name containing `"` and a line break yields a file name matching `^[A-Za-z0-9._-]+$` and a single-line `FN`; Martin's file name stays `Martin_Wolf_InfinYtree.vcf`.
- [ ] **Step 2: Run** `$TSX src/lib/team/business-card.test.ts`. Expected: FAIL.
- [ ] **Step 3: Implement** the changes above in `business-card.ts`; update the file's header comment (contact file address is `/team/<slug>.vcf` for every card).
- [ ] **Step 4: Run.** Expected: PASS, no "undefined" assertion fails.

### Task B2: The lookups

**Files:**
- Create: `src/lib/data/team-card.ts`
- Modify: `src/lib/team/card-path.ts` (add `normalizeCardSlug`)
- Test: `src/lib/data/team-card.test.ts`, `src/lib/team/business-card.test.ts` (path section)

**Interfaces:**
- Consumes: `serverBackendUrl()`, `cardFromRep`, `BusinessCard`.
- Produces:
  - `normalizeCardSlug(raw: string): string | null` in `card-path.ts` (trim, lowercase, `^[a-z0-9]+(-[a-z0-9]+)*$`, 3 to 60; no imports, the proxy loads this file)
  - `type TeamCardLookup = { status: "found"; card: BusinessCard } | { status: "none" } | { status: "unavailable" }`
  - `type TeamListItem = { slug: string; name: string; region: string | null }`; `type TeamListLookup = { status: "ok"; cards: TeamListItem[] } | { status: "unavailable" }`
  - `retrieveTeamCard(rawSlug: string, options?: { fetcher?: typeof fetch; baseUrl?: string; timeoutMs?: number }): Promise<TeamCardLookup>` and `retrieveTeamCards(options?): Promise<TeamListLookup>`, on the model of `lookupReferrer` (`src/lib/util/referral.ts`); no `"use server"`.

- [ ] **Step 1: Write the failing tests** with a fake `fetcher` that counts calls and records the URL and init:
  - `normalizeCardSlug`: `"Pirmin-Troger"` is `"pirmin-troger"`; null for `"ab"`, a 61-character string, `"pirmin troger"`, `"../x"`, `"a.b"`, `""`.
  - Found: 200 `{ card: { name: "Pirmin Troger", email, phone: "+3460000000", region: "Sales Europe", whatsapp: true } }` gives `found` with `card` equal to `cardFromRep("pirmin-troger", payload)`; the requested URL is `<baseUrl>/sales-cards/pirmin-troger` even when asked as `"Pirmin-Troger"`; the init has `cache: "no-store"` and a `signal`.
  - None: 200 `{ card: null }` is `none`.
  - Review Focus 3: malformed slugs (`"ab"`, `"Pirmin Troger"`, `"../x"`, 61 characters) are `none` and the fetcher is called zero times.
  - Review Focus 4, each `unavailable`: 404, 500, 200 with an HTML string body, a fetcher that throws, a fetcher that rejects with a `TimeoutError`, 200 with `{}`, `{ card: "x" }`, `{ card: { name: "" , ... } }`, `{ card: { name: "x" } }`.
  - List: 200 `{ cards: [ {slug,name,region}, ... ] }` is `ok` with the items; `{ cards: [] }` is `ok` with `[]`; 500, HTML, throw and an item without a valid slug or name are `unavailable`; the URL is `<baseUrl>/sales-cards`.
- [ ] **Step 2: Run** both test files. Expected: FAIL.
- [ ] **Step 3: Implement** `normalizeCardSlug` and `team-card.ts`; payload validation is explicit (types checked field by field), not a cast.
- [ ] **Step 4: Run.** Expected: PASS.

### Task B3: Card page, contact file, template, rewrite

**Files:**
- Create: `src/app/team/[slug]/page.tsx`, `src/app/team/[slug]/contact.vcf/route.ts`, `src/modules/team/templates/styles.ts`, `src/modules/team/templates/notice/index.tsx`
- Modify: `src/modules/team/templates/business-card/index.tsx`, `next.config.js`

**Interfaces:**
- Consumes: B1, B2, `cardMetadata`, `BusinessCardTemplate`, `getSiteUrl()` (as the existing `src/app/team/martin-wolf/page.tsx` imports it), `NOINDEX_METADATA`.
- Produces: `styles.ts` exporting `eyebrow`, `contactRow`, `actionButton` (moved from the card template, same strings) plus `pageShell` and `cardFrame` (the `<main>` and `<article>` class strings of the card); `TeamNotice({ title, children })` in the same shell and frame; the page `export default async function TeamCardPage({ params }: { params: Promise<{ slug: string }> })` with `generateMetadata`; `export async function GET(_req: Request, { params }: { params: Promise<{ slug: string }> }): Promise<Response>`.

- [ ] **Step 1: Template.** Move the style constants to `styles.ts` and import them in the card template; render the phone row only with a phone, the WhatsApp button only when `whatsappHref(card)` is non-null, and give the button grid two columns only when both buttons are there. No other change.
- [ ] **Step 2: Page.** `generateMetadata` and the page both resolve `normalizeCardSlug(slug)` (null: `notFound()` with no lookup) then `retrieveTeamCard`: `found` renders `BusinessCardTemplate` with `cardMetadata`; `none` is `notFound()`; `unavailable` renders `TeamNotice` (German title "Visitenkarte vorübergehend nicht erreichbar", text asking to try again in a moment) with metadata title "Visitenkarte | InfinYtree" and `NOINDEX_METADATA`.
- [ ] **Step 3: Contact file.** Same lookup; `none` or a malformed address is 404 (`"Nicht gefunden"`), `unavailable` is 503 with `Retry-After: 30`, `found` is `buildVCard(card, getSiteUrl())` with `Content-Type: text/vcard; charset=utf-8` and `Content-Disposition: inline; filename="<vcardFileName(card)>"`, as the two existing routes.
- [ ] **Step 4: Rewrite.** In `next.config.js` `rewrites()`, build an array that always holds `{ source: "/team/:slug.vcf", destination: "/team/:slug/contact.vcf" }` and adds the `/static/:path*` entry only `if (backendOrigin)`: the existing early `return []` must not skip the new entry. Keep it in array form (after-files), with a comment saying that a fixed route (the two code `.vcf` files) wins and why.
- [ ] **Step 5: Check:** the filtered typecheck of the touched files is clean; the dev server compiles. With no backend answering yet, `curl -s -o /dev/null -w '%{http_code}' localhost:8000/team/martin-wolf` is still 200, and the extracted `<main>` and head metadata of `/team/martin-wolf` and `/team/christoph-thomann` equal the B0 baseline byte for byte, and both `.vcf` bytes equal the baseline.

### Task B4: The `/team` page

**Files:**
- Create: `src/app/team/page.tsx`, `src/modules/team/templates/team-directory/index.tsx`
- Modify: `src/lib/team/card-path.ts`, `src/proxy.ts`, `src/modules/team/templates/business-card/metadata.ts`, `src/lib/team/business-card.test.ts`

**Interfaces:**
- Produces: `isTeamIndexPath(pathname: string): boolean` (`/team` and `/team/`, nothing else) in `card-path.ts`; `teamIndexMetadata(): Metadata` in `metadata.ts` (title "Unser Team | InfinYtree", a German description, canonical `/team`, `NOINDEX_METADATA`, the same share image); `TeamDirectory({ cards }: { cards: TeamListItem[] })`.

- [ ] **Step 1: Tests (red).** In the path section of `business-card.test.ts`: `isTeamIndexPath` is true for `/team` and `/team/`, false for `/team/martin-wolf`, `/teams`, `/hu/team`, `/team.vcf`, `/`; `isTeamCardPath("/team")` stays false; every code card's `pagePath` is still a card path. Run: FAIL.
- [ ] **Step 2: Implement** `isTeamIndexPath`; in `src/proxy.ts` serve it like a card (`if (isTeamCardPath(pathname) || isTeamIndexPath(pathname)) return serveTeamCard(request)`), updating the comments in both files to say `/team` is covered too. Run: PASS.
- [ ] **Step 3: Directory.** `TeamDirectory`: a heading ("Unser Team") with the card's eyebrow style, then one block-link row per card (name, region when present) to `/team/<slug>`, using `contactRow` and `eyebrow` from `styles.ts`, inside the card frame so the two read as one family. `app/team/page.tsx` calls `retrieveTeamCards()`: `ok` with cards renders the directory; `ok` with none renders `TeamNotice` ("Noch keine Visitenkarten", a line that they appear here once switched on); `unavailable` renders `TeamNotice` with the same "try again in a moment" wording as the card; `metadata = teamIndexMetadata()`.
- [ ] **Step 4: Check:** filtered typecheck clean; `curl localhost:8000/team` answers 200 in German with the notice (no backend yet).

### Task B5: Docs

**Files:** Modify `CLAUDE.md` (storefront), `../CLAUDE.md` (the parent folder, not a git repo), `../infiniytree-backend/CLAUDE.md` (a different repo; leave uncommitted).

- [ ] **Step 1: Storefront `CLAUDE.md`.** Rewrite the "Team cards" bullet: cards are admin-managed (rep's Business card box); `/team/<address>` and `/team` (proxy: `isTeamCardPath` and `isTeamIndexPath`); data from `retrieveTeamCard`/`retrieveTeamCards` with `no-store` through `serverBackendUrl()`; the card page now depends on the backend (a notice when it is down, contact file 503), unlike the proxy; `/team/<address>.vcf` is a rewrite in `next.config.js` to `<address>/contact.vcf` (a fixed route wins, which keeps the two code `.vcf` files); the two code cards (`MARTIN_WOLF`, `CHRISTOPH_THOMANN`) stay until the owner has entered them in the admin and asked for the move (delete the two constants, folders and routes; addresses fall through); where the tests are.
- [ ] **Step 2: Parent `CLAUDE.md`.** Add a row `Team cards ──GET /sales-cards/:slug and /sales-cards──> Sales Commission plugin (card fields on the rep)` to the data-flow diagram and a "Business cards" line under "Key cross-system connections" (the admin box, the two public routes, read server-side at `MEDUSA_BACKEND_URL`, and that a release with the change needs `db:migrate`).
- [ ] **Step 3: Backend `CLAUDE.md`.** One bullet in the Sales Commission section: the Business card box, the public routes (not routed by Nginx), the release needs `db:migrate`, rules in the plugin README.

### Task B6: End to end

**Files:** none in the repos. Scratch: `<scratchpad>/stand-in-backend.mjs`.

- [ ] **Step 1: Stand-in backend.** A Node script on port 9000 (free at plan time; check with `lsof`) that serves `GET /sales-cards/:slug` and `GET /sales-cards` from an in-memory list exactly as the contract says (always 200, `{ card: null }` for unknown, lowercased lookup), `POST /__set` to replace the list, `GET /__hits` for the request count, and 404 for everything else. Seed: Pirmin (`pirmin-troger`, `+3460000000`, `Sales Europe`), `parity-martin` and `parity-christoph` with Martin's and Christoph's exact data, and one card with no phone and no region.
- [ ] **Step 2: Cards, dev server.** With the stand-in and the preview server running, check by `curl` and `pagetext.mjs`: `/team/pirmin-troger` is 200 and shows the name, "Sales Europe", `tel:+3460000000`, `https://wa.me/3460000000` and the link `/team/pirmin-troger.vcf`; `/team/Pirmin-Troger` is 200; `/team/pirmin-troger.vcf` is 200 `text/vcard` with the exact vCard of B1's Pirmin test and `Content-Disposition` `Pirmin_Troger_InfinYtree.vcf`; `/team/pirmin-troger/contact.vcf` answers the same; `/team/nobody-here` is 404; `/team/ab` is 404 and `/__hits` did not move; the card with no phone shows no call or WhatsApp button and its `.vcf` has no `TEL`.
- [ ] **Step 3: Parity.** `/team/parity-martin` and `/team/parity-christoph` `<main>` and head metadata equal the baseline of `/team/martin-wolf` and `/team/christoph-thomann` apart from the address in canonical and `og:url`; their `.vcf` bytes equal the baseline's. This is the check for the later move.
- [ ] **Step 4: Old addresses.** `/team/martin-wolf`, `/team/martin-wolf.vcf`, `/team/christoph-thomann`, `/team/christoph-thomann.vcf` still equal the B0 baseline while the stand-in knows nobody of those names.
- [ ] **Step 5: `/team`.** Lists the live stand-in cards sorted by name with working links, `noindex`, German `<html lang>`; after `POST /__set` with an empty list it shows the empty note; switch Pirmin off in the stand-in and `/team/pirmin-troger` is 404 on the very next request and gone from `/team`.
- [ ] **Step 6: Backend down.** Stop the stand-in (by its process ID): `/team/pirmin-troger` is 200 with the "try again" notice, `/team` the same, `/team/pirmin-troger.vcf` is 503, the old four addresses still answer, and the dev server log shows no stack trace for these requests. Start it again.
- [ ] **Step 7: Production build.** `yarn build` in the storefront (with `NEXT_PUBLIC_TURNSTILE_SITE_KEY=` blank as `CLAUDE.md` says), then `yarn start` on port 8123 with the stand-in running, and repeat Steps 2 to 5 in short against 8123, above all: the old four addresses answer from code, a new name's `.vcf` goes through the rewrite, `/team/<name>` pages are dynamic. If the build cannot run without the real backend, say so and rely on the scratch-app result and the dev checks. Stop the server by its process ID.
- [ ] **Step 8: Eyes.** In the browser pane (`mobile` preset) screenshot `/team/pirmin-troger`, the no-phone card and `/team`; reset the viewport to `desktop`. Then stop the stand-in and the preview server.
- [ ] **Step 9: Full checks:** all storefront tests of the touched areas (`business-card.test.ts`, `team-card.test.ts`, `backend-url.test.ts`, `referral.test.ts`), `npx eslint` on the touched files, filtered `tsc`. `git status --short` in the storefront, the backend and the plugin: only the files this plan names.

---

## Hand-over (the closing message, not code)

- Branches and nothing committed; what changed per repo; the test and check results as they came out, including anything that could not be checked.
- Release order for the owner: plugin `npm version minor`, tag or `npm run release:backend`; the backend pull request, merge, deploy, `db:migrate`; storefront deploy; then the admin steps (Pirmin first, then Martin and Christoph with exactly their printed name, email and phone).
- The move for Martin and Christoph is a separate small change made on the owner's word; until then their admin edits change `/team` and the nested contact file, not their live pages.
- Open points: Pirmin's number looks one digit short for Spain; the saved contact on iPhone and Android is untested; cards have no cache, so a backend restart shows the "try again" notice; the backend `CLAUDE.md` edit sits uncommitted in that repo.
