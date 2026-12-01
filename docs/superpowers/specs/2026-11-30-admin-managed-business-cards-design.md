# Admin-managed business cards for sales reps

**Date:** 2026-11-30
**Status:** Go-ahead to build given in chat on 30 Nov ("I will add their data and Pirmin's after you build"). This version adds two requirements from that message: the printed addresses never change, and a `/team` page lists every card.
**Repos touched:** `medusa-plugin-sales-commission` (a separate repo, release 0.4.0), `infiniytree-backend` (vendors the release and runs its migration) and `infinytree-storefront` (this repo): three changes, in that order

## Goal

A sales rep's digital business card, the page behind a printed QR code together with its "save contact" file, is made and edited in the shop admin, on the rep's own page. Adding a rep and switching their card on is all it takes to get `infinytree.com/team/<address>` and a place on the `/team` page: no code change and no storefront deploy per person.

From the request: "make it editable from admin", "add all necessary/missing fields to make their landing page and business card work just like we already have the code for frontend template. I just want to make it dynamic." A rep has Name, Email and Phone (optional) today. Pirmin Troger (region "Sales Europe") is the first card made this way. "Landing page and business card" is read as the `/team/<address>` page and the contact file it saves; the page's look and wording do not change.

Then: "I do not want to lose Martin's and Christoph's cards qr codes because clients have shared them already ... I need the urls to stay as they are for existing ones ... I also need a page for `team` that shows all cards."

## Why now

Martin Wolf's card is three code files, and Christoph Thomann's was built the same way; a third would mean three deploys for three people. The owner's questionnaire of 17 October proposed this admin-managed version and has no answers in it; the request here is to go ahead.

## Goals

- A **Business card** box on each rep's admin page: a switch, an address, a region and a WhatsApp switch. The card shows the rep's own name, email and phone.
- `/team/<address>` and its contact file `/team/<address>.vcf` are rendered from the rep's data by the template we already have, with no change to how a card looks.
- `/team` is one page listing every live card; each tile opens that card.
- Switching a card off, or deactivating or deleting its rep, takes the page offline and off `/team` at once: the storefront asks the backend on every visit.
- **Existing addresses never change.** `/team/martin-wolf`, `/team/martin-wolf.vcf`, `/team/christoph-thomann` and `/team/christoph-thomann.vcf` answer at every step of the rollout and after it: from code until the owner has entered the two in the admin and asked for the move, from the admin's data after it, with the same content.

## Non-goals (this round)

- QR code download in the admin, a photo, languages other than German, a job-title field (the page hides the title, and the saved contact's title line is the region, as today).
- A separate card phone or email: the card shows what the rep record has.
- A rep editing their own card in the sales portal.
- The website button carrying the rep's client link (`?ref=CODE`): it changes who earns commission, which is the owner's decision. The button stays a plain link to the shop.
- Search engines listing cards or `/team`: they stay `noindex`.
- A separate "show on /team" switch: a live card is listed. Contact buttons on the `/team` tiles.

## Anti-goals

- A card that stays online after it was switched off because a cached copy lingers.
- Anything but name, email, phone, region and the WhatsApp flag leaving the backend through the public card route (no ids, notes, payout currency or client link code), or anything but address, name and region through the list behind `/team`.
- A card that goes public by itself: existing and new reps start with the card off.
- A printed address that stops answering: not at a deploy, not while the owner enters the data, not at the move.

## Constraints

- A plugin change is a release: version bump, a vendored tarball in the backend, `db:migrate` after the deploy. The plugin's master (0.2.0) lacks the client-link work the backend already runs (0.3.0, branch `feat/client-referrals`, not merged), so the release is built on that branch. Merging it into master is a separate housekeeping decision, not part of this work.
- The plugin's own routes are not reachable through the public domain (Nginx sends Medusa's paths only). Storefront server code calls them at `MEDUSA_BACKEND_URL` through `serverBackendUrl()`, as `lookupReferrer` does for `/sales-links/:code`.
- Next.js 16's data cache serves an expired copy once while it refreshes in the background (`patch-fetch.js`), and stores only status 200 answers. A card switched off could therefore still show to one more visitor, and a refresh that came back 404 would leave the old copy in place. So the storefront asks the backend on every visit (`cache: "no-store"`, as `lookupReferrer` does) and the public routes answer 200 with `card: null` for "no card", never 404. That keeps "no card" (an answer) apart from a missing route or an unwell backend (404, 5xx, no answer), for which the storefront shows its "try again" notice.
- Cards and `/team` sit outside the markets, in German, behind the proxy. `/team/<name>` is already handled there (`isTeamCardPath`); `/team` itself is not a card path, so today it falls through to the proxy's market handling and needs its own branch beside `serveTeamCard`. A path with a dot (`contact.vcf`) passes the proxy untouched, so the contact file needs no proxy change.
- **How the old addresses survive.** A fixed route beats the `[slug]` route in Next.js, so while the two code cards exist their folders keep answering. A contact file for a new card cannot live in a folder called `[slug].vcf`, so `next.config.js` rewrites `/team/:slug.vcf` to `/team/:slug/contact.vcf`: an after-files rewrite, which only runs when no fixed route matched, so the two code files win for their names. Tried in a scratch app on Next 16.2.12, in dev (Turbopack) and in a production build: `martin-wolf` and `martin-wolf.vcf` still answered from their own routes, `pirmin-troger` and `pirmin-troger.vcf` went to the dynamic ones, the nested address answered too, and `/team` itself answered. The storefront's existing `rewrites()` returns early when there is no backend origin; the new entry has to sit outside that early return.
- The admin UI is English only.
- The phone number given for Pirmin has 8 digits after +34, one short for Spain. It has to be checked before his card goes live: a format check cannot tell a wrong number from a right one. (The sample number in the tests is made up and has the same shape.)

## Approaches considered

| | Where the card lives | Costs | Verdict |
|---|---|---|---|
| **A. Fields on the rep, in the plugin** | `sales_rep` gets four columns, a box on the rep's page, two public routes | A plugin release and a migration | **Picked.** One record per person; a deactivated or deleted rep takes its card with it; one place to edit |
| B. A separate "Team cards" list in the backend | A new module like pages and blog | No plugin release, but each person is typed twice (name, email, phone) and nothing ties the card to the rep being active | Rejected |
| C. Keep cards in code, in one data file | One list in `business-card.ts` | No admin, and each person still needs a deploy | Fails the goal |

## Design

### Data (plugin, `sales_rep`)

| Column | Type | Default | Meaning |
|---|---|---|---|
| `card_enabled` | boolean | false | The card is public |
| `card_slug` | text, null | null | The address: `/team/<card_slug>`. Unique among reps that are not deleted (a partial unique index, like `client_link_code`) |
| `card_region` | text, null | null | The line under the name. Commas separate places: `Tirol, Österreich`, `Sales Europe` |
| `card_whatsapp` | boolean | true | Show the WhatsApp button (on today, as in the template) |

One additive migration. Existing reps get `card_enabled = false`.

Rules:

- **Address:** lowercase letters, digits and single hyphens (`^[a-z0-9]+(-[a-z0-9]+)*$`), 3 to 60 characters. A dot or slash would make the proxy treat the page as a file or another route. Renaming a rep never changes it. The lookup ignores case.
- **Switching on needs** an address, and a phone that is empty or in international format: after removing spaces, dashes and brackets, `+` and 8 to 15 digits (a leading `00` counts as `+`). Switching off and editing are never blocked.

### Admin API (plugin)

`GET` and `POST /admin/sales-reps/:id/card`, next to `client-link`. `GET` returns `{ card: { enabled, slug, region, whatsapp, url, live, reason } }`: `url` is the shop address plus `/team/<slug>` (from the module's `storefront_url`; null without it or without an address), `live` means enabled, rep active and an address set, and `reason` says why not (`off`, `rep_inactive`, `no_address`). `POST` is validated by a zod schema through `middlewares.ts`, saved by a small workflow with a compensating step, and answers with the same shape. Stable error codes: `address_invalid`, `address_taken`, `phone_not_international`. The existing rep update route and `updateSalesRepStep` do not change.

### Admin UI (plugin)

`src/admin/components/card-section.tsx`, in the right column under Client link: an On/Off badge with the reason, the address as a link with a copy button, region, WhatsApp, and an Edit drawer (switch, address with the shop's address as prefix and `firstname-lastname` suggested from the name, region with the comma hint, WhatsApp switch). A note says the card shows the rep's name, email and phone to anyone with the link. Beside the address field of a card that has had an address, a warning says that changing it breaks every printed code and shared link to the old one (a warning, not a block). Without `storefront_url` the box says `STOREFRONT_PUBLIC_URL` isn't set, as the Client link box does.

### Public routes (plugin)

Siblings of `/sales-links/:code`. Both always answer HTTP 200 with `Cache-Control: no-store`.

- `GET /sales-cards/:slug`: `{ card: null }` for an unknown address, a card that is off, or a rep who is inactive or deleted: one answer for all of them, so guessing teaches nothing. Otherwise `{ card: { name, email, phone, region, whatsapp } }`, exactly those five.
- `GET /sales-cards`: `{ cards: [{ slug, name, region }] }` for every live card, sorted by name; an empty list when there are none. Three fields only: the `/team` page needs no more, and a list of everyone is the one place a scraper could take all details in one go, so email and phone stay out of it.

### Storefront

- `src/lib/team/business-card.ts`: `BusinessCard` gets `whatsapp: boolean`, and `phone` and `phoneDisplay` become optional. The two code cards set `whatsapp: true`. A pure `cardFromRep(slug, payload)` builds a card: `name` splits at its last space into first and last name (for the vCard's `N` line; a one-word name is all first name; the page shows the name as typed), `region` splits on commas into `place`, the phone is cleaned for `tel:` and `wa.me` and shown as typed, and the organisation is InfinYtree. A phone that does not clean to an international number is dropped (the card then shows without call buttons) rather than printed as a broken link. `buildVCard` leaves out `TEL` without a phone and `TITLE` without a region. `cardDescription` copes with no place. `vcardPath` stays `/team/<slug>.vcf` for every card: the address already printed and saved.
- `src/lib/data/team-card.ts`: `retrieveTeamCard(slug)` and `retrieveTeamCards()` call the public routes through `serverBackendUrl()` with `cache: "no-store"` and a short timeout. `retrieveTeamCard` answers a card, "none" (the backend said there is no such card) or "unavailable" (no usable answer); `retrieveTeamCards` answers the list or "unavailable". With the backend unavailable the card page and `/team` show a plain German "try again in a moment" notice, not a crash, and the contact file answers 503.
- `src/app/team/[slug]/page.tsx`: `generateMetadata` and the page, both through `cardMetadata()` and `BusinessCardTemplate`; a null answer is `notFound()`, and so is a slug that is malformed once lowercased, without any backend call. `src/app/team/[slug]/contact.vcf/route.ts`: the same lookup, 404 for null, otherwise the vCard with today's headers. `next.config.js`: the rewrite described under Constraints.
- `src/app/team/page.tsx`: the `/team` page, in German, `noindex`, canonical `/team`. A heading and one tile per live card (name, region), each tile a link to `/team/<slug>`; the card's own frame, badge and type styles, so the two read as one family. With no live card, or with the backend unreachable, a short German note instead of an empty page. `card-path.ts` gets `isTeamIndexPath` and `src/proxy.ts` serves `/team` the way it serves a card (German, outside the markets).
- `BusinessCardTemplate`: no phone row without a phone; WhatsApp only with a phone and the flag; a lone button spans the full width.
- Martin's and Christoph's folders, routes and data stay exactly as they are in this build.
- Docs: `CLAUDE.md` (storefront "Team cards", the parent data-flow table, and the backend's if it lists the plugin's routes) and the plugin README.

### Rollout

Each step needs the one before.

1. Plugin: a branch off `feat/client-referrals`, version 0.4.0, released the way the README describes (tag, or `npm run release:backend`). The backend pull request says it needs `db:migrate`.
2. Backend: merge that pull request, deploy, run `db:migrate`.
3. Storefront: deploy. The two old cards are unchanged; `/team` answers with its empty note until a card is on.
4. Admin: create Pirmin (Sales Reps → Create: name, email, phone), then in his Business card box set the address `pirmin-troger` and the region `Sales Europe` and switch it on. Open `infinytree.com/team/pirmin-troger` and save the contact on a phone. He appears on `/team`.
5. Admin: enter Martin and Christoph the same way (create them as reps if they are not yet), with exactly the name, email and phone their cards show today, the addresses `martin-wolf` and `christoph-thomann`, the regions `Tirol, Österreich` and `Österreich`, WhatsApp on. Their live pages do not change yet. Check them on `/team`, and open `/team/martin-wolf/contact.vcf`, which is already served from the admin's data, and compare it with `/team/martin-wolf.vcf`.
6. The move, a separate small change I make only when asked: delete `MARTIN_WOLF`, `CHRISTOPH_THOMANN`, their two page folders and two contact-file routes. Their addresses then fall through to `[slug]` and the rewrite, with the same content. Deploy, then open both printed addresses and both `.vcf` files and compare them with today's.

Rollback: the migration is additive and every card starts off, so deploying the previous versions is enough. For step 6, redeploying the commit before it brings the code cards back.

After the move, a printed code stops answering only if its card is switched off, its rep deactivated or deleted, or its address edited in the admin; and those two pages then depend on the backend answering, which plain code never did.

## Testing

- Plugin: unit tests for the address rules, phone cleaning and the address suggestion; module tests for the unique address; route tests that a card that is off, a rep who is inactive and a deleted rep all give `{ card: null }` with status 200 and drop out of the list, that a live card carries exactly five fields, and that a list item carries exactly three.
- Storefront: `business-card.test.ts` extended for `cardFromRep` (name split, region split, phones in several formats), a card with no phone or no region (no "undefined" in the page text, the description or the saved contact), the vCard, and `isTeamIndexPath`; tests of `retrieveTeamCard` and `retrieveTeamCards` with a fake fetcher (card, null, backend down).
- Old addresses, in a production build of the storefront against a stand-in backend: `/team/martin-wolf`, `/team/martin-wolf.vcf` and the same two for Christoph answer from code with today's content; a new name's page and `.vcf` answer from the stand-in; `/team` lists it; a card switched off in the stand-in is gone on the next request.
- The move, before it is made: the dynamic page and contact file fed Martin's and Christoph's exact data give the same text and the same bytes as their code pages.
- By hand: the dev server against a development backend, Pirmin's card beside Christoph's, and the contact saved on an iPhone and an Android phone (not testable from the development machine today).

## Calls I made (check these)

1. The card lives on the rep, which needs the plugin release.
2. It shows the rep's own name, email and phone. A personal login address becomes public once the card is on, so a card is switched on only after the rep agrees, and Martin's and Christoph's reps must carry the email and phone their cards show today.
3. Region is one line with commas between places, so Martin's and Christoph's pages and saved contacts come out exactly as today.
4. WhatsApp is a per-rep switch, on by default, as today.
5. No job-title field, and the website button stays the plain shop link.
6. Edits and switching off show at once, because there is no cache between the storefront and the backend. (An earlier draft had a 60-second cache; Next serves an expired copy once while it refreshes, so a switched-off card could still show to one more visitor.) The price: while the backend restarts, a card shows the "try again" notice, where a cache would have kept serving the last copy. A copy kept in the storefront's memory for such moments can be added later without changing the rest.
7. The contact file stays at `/team/<address>.vcf` for every card, served by a rewrite (tried, see Constraints). Its real route is `/team/<address>/contact.vcf`, which also answers.
8. Martin and Christoph move over last, in their own change and only on the owner's word, so their printed QR codes never depend on the order of deploys. Until then an edit to either in the admin changes `/team` and the nested contact file, not their live page.
9. `/team` lists every live card, with name and region only, sorted by name. Email and phone are one tap deeper, on the card.
10. Changing a live address gets a warning, not a lock: renaming a rep never changes it, and a deliberate change stays possible.

## Left to the builder

File and migration names, the wording of the admin box and its error messages, the wording and exact look of `/team` and of the unreachable state, and the plugin's release route (tag or local script).
