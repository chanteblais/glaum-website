# glaum.ca — Session Brief

Loaded automatically at the start of every Claude session in this repo (via
`CLAUDE.md` → `@AGENTS.md`). Deliberately short; the detailed docs in `docs/`
are read on demand. Same pattern as the camp app and All Hands repos.

## This repo, not that one

This is the public **glaum.ca** site (marketing pages; the Glåümer Registry
is shelved on the `feat/registry` branch until it's right).
It is **not** the Glåüm camp member app — that is `../glaum-camp-website`
(deployed at camp.glaum.ca), with its own database, docs, and conventions.
Nothing here talks to the camp app or its Supabase database, and the camp
dev board (`~/Documents/Glaum/TASKS.md`) does not track this project.

Before your first commit: `git rev-parse --show-toplevel` must end in
`/glaum-ca`. A session about members, shifts, groups, admin, schedule, or
messaging belongs in the camp repo — stop and switch rather than commit here.
(The camp repo has a pre-commit tripwire for the reverse mistake.)

## This is NOT the Next.js you know

Next.js 16 has breaking changes — APIs, conventions, and file structure may
differ from training data. Read the relevant guide in
`node_modules/next/dist/docs/` before writing any Next code. Heed deprecation
notices.

**Stack:** Next.js 16 (App Router, Turbopack) · React 19 · TypeScript ·
Tailwind v4 (CSS-first `@theme`, no `tailwind.config`) · no database ·
(sign-in via Nookery handoff, optional) ·
Vercel (target; not yet deployed — the live glaum.ca is still the old
static site).

## Detailed docs — read only when relevant, don't preload
- `docs/architecture.md` — routing, rendering, fonts/images, embeds,
  config, deploy
- `docs/database.md` — there is none right now; what the shelved Registry
  needs and where its schema lives
- `docs/features.md` — every page and section, who it's for, key states
- `docs/design-system.md` — tokens, fonts, CSS classes, component patterns,
  and the house voice
- `docs/branching.md` — branch/merge/ship rules, parallel-session guard
- `docs/qa-log.md` — what's known-and-deliberate (don't re-report), open
  items, highest-value manual tests

## Conventions & gotchas
- **Branching:** `main` = deployable. Branch for anything non-trivial
  (`type/slug`: `feat/` `fix/` `ux/` `docs/` `chore/`), verify, merge
  `--no-ff`, delete the branch. Tiny tweaks may go straight to `main`.
  Remote: `origin` = github.com/chanteblais/glaum-website (public, added
  2026-09-12). Push `main` only after Chanté has approved the change;
  Vercel is not wired to this repo yet, so a push does not deploy. Full
  rules: `docs/branching.md`.
- **Verify:** `npm run check` (tsc + eslint) plus a click-through of the
  affected pages on a local dev server. No test suite exists.
- **Review server (standing task):** once a change is implemented, start
  the dev server and leave it running so Chanté can look
  (`npm run dev -- -p 3001`, background). Port **3000 is Chanté's** — don't
  start or stop anything there unless she asks. Give a review checklist:
  each page to visit and what to look for. Never kill a server you didn't
  start; check `lsof -nP -iTCP:<port> -sTCP:LISTEN` first.
- **Docs before commit (standing task):** fold the change into
  `docs/database.md` (schema + ledger), `docs/features.md`,
  `docs/architecture.md`, `docs/design-system.md` as relevant, so docs land
  in the **same commit** as the code. A commit that changes schema, routes,
  or UX with untouched docs is incomplete.
- **Images:** optimize before committing. Photos/scans → `.webp`;
  illustrations with alpha → palette-quantized PNG (sharp is in
  `node_modules` via Next; `docs/design-system.md` → Images has the recipe).
  Nothing over ~1 MB in `public/images/` without a reason.
- **The Registry is shelved** (2026-09-12) on `feat/registry`: its routes,
  `lib/` data layer, `db/schema.sql`, and the Drizzle/PGlite/postgres deps
  all live there. Don't rebuild it on `main`; revive the branch. Its docs
  are kept in `docs/` marked as shelved so the design survives.
- **Every page is static.** No server actions, no database. The only dynamic
  code is the `/auth/*` Nookery sign-in handoff (`docs/architecture.md`); its
  env vars are optional.
- **The events page is also shelved** (2026-09-12): it was one hardcoded
  Luma event and a banner. Last version is on `main` at the commit before
  the "Shelve the events page" merge; `docs/features.md` describes it.
- **Copy has two registers** (see `docs/design-system.md` → Voice): the
  bureaucratic-satire voice ("Department of Records & Resonance") for the
  404, buttons, footnotes and most of the site, and a plain sincere voice for the essays
  and the tenet/policy cards. Don't let the joke leak into the sincere
  sections.
- **Entry overlay** (`EntryScreen`) is gated by the `glaum_initiated` cookie
  (1 year). Clear it to see the overlay again.
- `next.config.ts`: `images.qualities` allows `quality={100}` for scans;
  `turbopack.root` is pinned because a stray `package-lock.json` sits in
  the parent folder.

## Key files
- `app/page.tsx` — home (hero, testimonials, Glåümises, the sincere essays
  with the values triptych, tenets, policies, newsletter)
- `components/` — `Nav`, `Footer`, `EntryScreen`, `NewsletterSignup`
  (Brevo), `DecreeCard`, `ValuesTriptych`, `SectionHeading`,
  `SectionDivider`, `Sigil`, `TenetIcon`
- `app/globals.css` — all design tokens and the house CSS classes
- `lib/` — empty right now (the Registry's data layer is on `feat/registry`)

## Design (brief; full in `docs/design-system.md`)
Lilac gradient page ground · Ink `#2a1836` body text · Gold `#c8a848` rules and
frames, Gold-deep `#634d0b` headings · Plum `#3b204a` / Plum-deep `#241430`
for nav, footer, dark bands · Parchment `#fdf8e7` cards · Magenta `#d239f8`
primary CTA. Display font Tokyo Dreams (`.font-tokyo`; `.font-tokyo-plain`
for long titles), body Libre Baskerville.
