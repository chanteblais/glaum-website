# Architecture

## Stack

- **Next.js 16** App Router with Turbopack, **React 19**, TypeScript.
- **Tailwind v4** — CSS-first. Tokens are declared in `@theme inline` in
  `app/globals.css`; there is no `tailwind.config`. Utilities like
  `text-gold-deep` and `font-tokyo` come from those tokens.
- **No database, no server actions.** Env vars exist only for the Nookery
  sign-in handoff (below) and are optional: unset, the site behaves as before.
  The Registry (which
  had all three) is shelved on `feat/registry`; the sections below marked
  *shelved* describe it so the design survives.
- Deploy target: **Vercel**. Not yet deployed.

## Routes

| Route | File | Rendering | Purpose |
|---|---|---|---|
| `/` | `app/page.tsx` | static | Home: hero, testimonials, Glåümises, essays + values, tenets, policies, newsletter |
| any other | `app/not-found.tsx` | static | 404 in the Department voice |
| `/auth/start` | `app/auth/start/route.ts` | dynamic | Begins the Nookery handoff (state + PKCE cookie → redirect) |
| `/auth/callback` | `app/auth/callback/route.ts` | dynamic | Ends it: state check, code exchange, sets the session cookie |
| `/auth/signout` | `app/auth/signout/route.ts` | dynamic, POST | Clears glaum.ca's session cookie |
| `/auth/me` | `app/auth/me/route.ts` | dynamic | Display-only viewer JSON for the Nav (keeps pages static) |

`app/layout.tsx` wraps everything in `Nav` + `main` + `Footer` and loads the
fonts. The only route handlers are the four `/auth/*` ones; there are no server actions.

*Shelved (`feat/registry`):* `/registry` (directory), `/registry/register`
(Form 7-G), `/registry/[slug]` (certificate), `/registry/[slug]/amend`
(Form 7-G(a)), all `force-dynamic`, plus `app/registry/actions.ts`.

Nav anchors on the home page: `#testimonials`, `#values` (the Glåümises
section, labelled "Benefits" in the nav), `#attunement` (the "Is this a
joke?" essay), `#tenets`, `#policies`. Each anchored element has
`scroll-mt-24` to clear the fixed nav.

## Data flow

Every page is a server component with no data dependencies. The client
components (`EntryScreen`, `NewsletterSignup`) are self-contained and never
fetch; `Nav`'s `AccountSlot` fetches `/auth/me` once on load.

## Shelved: the Registry's data flow, server actions, auth, moderation

Kept for when `feat/registry` comes back. On that branch:

- `lib/db.ts` picks Drizzle over `postgres` when `DATABASE_URL` is set,
  otherwise PGlite persisted to `.data/glaum-registry/` with the schema
  and three seed records applied on first use. One connection promise is
  memoized on `globalThis`.
- `lib/glaumers.ts` has `listGlaumers` / `getGlaumerBySlug` /
  `createGlaumer` / `updateGlaumer`.
- `app/registry/actions.ts` has two server actions sharing `parseForm`
  (validates against the vocabularies in `lib/registry-options.ts` and the
  length limits: name 1–60, location ≤ 80, testimony ≤ 600). Failures
  redirect back with `?error=<code>`; `RegistryForm.tsx` maps codes to the
  Department's error copy. Slugs are the folded name + a 6-char suffix.
- **Auth is the Amendment Key:** a UUID `edit_token` per row, shown once
  in the post-registration URL, required as `?key=` to amend, compared with
  strict equality. No accounts, no recovery, never logged.
- **Moderation** is the `hidden` flag, flipped in the database; hidden rows
  vanish from the list and 404 everywhere.
- Registry pages export `dynamic = "force-dynamic"` and writes call
  `revalidatePath`.
- `next.config.ts` on that branch adds
  `serverExternalPackages: ["@electric-sql/pglite", "postgres"]` because
  PGlite loads WASM at runtime.

## Rendering and caching

- Every page is static at build time (the `/auth/*` handlers are dynamic;
  pages never read the session — only `getViewer()` does, and no page calls it yet). Copy changes need a redeploy.

## Fonts and images

- Fonts via `next/font`: Libre Baskerville from Google (400/700, italic);
  Tokyo Dreams and Tokyo Dreams Plain from `public/fonts/*.otf` as local
  fonts. Each exposes a CSS variable that `globals.css` maps to
  `--font-tokyo`, `--font-tokyo-plain`, `--font-baskerville`.
- Images through `next/image`. `images.qualities: [75, 100]` in
  `next.config.ts` permits `quality={100}` on the Glåümises scan and the
  value panels. Source assets live in `public/images/`; see
  `docs/design-system.md` → Images for the optimization recipe.

## Third-party embeds

- **Brevo** newsletter: `NewsletterSignup` posts the form to a Brevo
  `sibforms` endpoint with `target="brevo-frame"` (a hidden iframe) so the
  page never navigates, then swaps to a thank-you after 800 ms. There is no
  real success signal.
- **Luma** (shelved with the events page, 2026-09-12): the page hardcoded
  `LUMA_EVENT_SLUG` and `LUMA_EVENT_ID` and rendered the simple embed in
  an iframe with a fallback link.
- **Instagram** link in the footer.

## Sign-in handoff with Nookery (`/auth/*`, `lib/handoff.ts`, `lib/session.ts`, `lib/viewer.ts`)

glaum.ca has no accounts of its own. A visitor can sign in through **Nookery**
(Clerk, nookery.io) by an authorization-code handoff with PKCE; the other
half is in the Nookery repo (`docs/domains.md` → "Linked sites"). There is
no Clerk satellite and no Clerk code here.

1. `/auth/start?next=/path` makes `state` + a PKCE `code_verifier`, stores them
   (HMAC-signed, httpOnly, Secure, SameSite=Lax, 15 min) in the handoff cookie,
   and 303s to `nookery.io/api/sso/start` with `return`, `state`, `code_challenge`.
   `return` is exactly `https://glaum.ca/auth/callback` (or `www.`, matching the
   visitor's host) — Nookery's allowlist is an exact match.
2. Nookery signs them in if needed and returns to `/auth/callback?code&state`.
3. The callback **compares `state` to the cookie first** (constant time); a mismatch,
   missing or expired cookie goes to `/?auth=failed` without contacting Nookery. The
   handoff cookie is single use. **On a mismatch/missing cookie the code is burned**: the
   callback calls the exchange with a fresh throwaway well-formed verifier (a wrong
   well-formed verifier consumes the code on Nookery's side), then redirects clean. A
   Nookery 500 means the code was already consumed, so the handoff is restarted once
   (`/auth/start?r=1`), never retried with the same code. Then it POSTs `{code, code_verifier}` plus the
   `x-linked-site-secret` header to `/api/sso/exchange` (server to server, 8 s timeout),
   sets glaum.ca's own session cookie and redirects to a clean URL (`Referrer-Policy:
   no-referrer`, so the code leaves the address bar). 10 callbacks/min/IP/instance
   (best effort, in memory).
4. **Session cookie** (`__Host-glaum_session` in production): HMAC-SHA256 signed JSON
   `{clerkUserId, name, avatar, membership:{status,role}|null, issuedAt}`. Honoured for
   24 h from `issuedAt`; the cookie lives 30 days so "expired" can be told from "never
   signed in". After 24 h `AccountSlot` re-runs the handoff **once per browser tab**
   (sessionStorage guard); if their Nookery session is gone they see Nookery's sign-in.
5. **`getViewer()`** (`lib/viewer.ts`, server only) → `visitor` | `account` (signed in,
   not approved) | `member` (**`membership.status === "approved"` only**, never mere
   membership). Calling it makes that page dynamic — the Nav avoids this by asking `/auth/me`.
6. `/auth/signout` (POST) clears the cookie only; it does not sign them out of Nookery.
7. Failures redirect to `/?auth=failed` (or `=unavailable`); `components/AuthNotice.tsx`
   reads the param on the client, shows a dismissible notice and strips it from the URL.

If `LINKED_SITE_SECRET` or `GLAUM_SESSION_SECRET` (≥ 32 chars) is unset the whole
thing is off: `/auth/start` redirects to `/?auth=unavailable`, `/auth/me` reports
`enabled:false`, and the Nav shows nothing.

**Env vars (Vercel → Production; never in client code)**

| Var | Value |
|---|---|
| `LINKED_SITE_SECRET` | **Must match Nookery's** (already set there): copy the value from the Nookery Vercel project; do not generate a new one. Rotate by changing both |
| `GLAUM_SESSION_SECRET` | a different long random string, ≥ 32 chars (`openssl rand -base64 48`); rotating it signs everyone out |
| `NOOKERY_ORIGIN` | optional; default `https://www.nookery.io` (the apex 308s to www). Leave unset in production |
| `AUTH_CALLBACK_URL` | optional, local dev only (e.g. `http://localhost:3001/auth/callback`); Nookery's allowlist must contain it, so leave unset in production |

**Local testing:** Nookery's allowlist (`lib/linked-sites.ts`) holds only the two `https://(www.)glaum.ca/auth/callback`
URLs, so a localhost callback is refused (live 400) and the full loop cannot run against live Nookery from a laptop. Run a stub of
`/api/sso/start` + `/api/sso/exchange` and set `NOOKERY_ORIGIN=http://localhost:4010`, `AUTH_CALLBACK_URL=http://localhost:3001/auth/callback`,
`LINKED_SITE_SECRET=<anything>`, `GLAUM_SESSION_SECRET=<40+ chars>`, then `npm run dev -- -p 3001`.

Not done / known limits: no "silent" first-visit attempt (Nookery has no `prompt=none`;
redirecting every new visitor to a sign-in page would be wrong for a public site), so
signing in is always a click. Next's dev server logs the callback URL, including the
single-use code; it is useless without the verifier.

## Config (`next.config.ts`)

- `images.qualities: [75, 100]`.
- `turbopack.root: __dirname` — a stray `package-lock.json` in the parent
  folder would otherwise confuse root detection.

## Deploy (not yet done)

The site needs nothing but a build. Create a Vercel project from
`chanteblais/glaum-website` (Next.js preset, no overrides), check the
`.vercel.app` URL, then move the `glaum.ca` and `www.glaum.ca` domains
from the old `glaum-website` Vercel project (the static v1 site) to the
new one. When the Registry returns it will additionally need a hosted
Postgres, `db/schema.sql` run once, and `DATABASE_URL` set.

The GitHub remote exists (`chanteblais/glaum-website`, since 2026-09-12)
but no CI does. A workflow running `npm run check` on push and PR is the
obvious first step (the camp repo's `.github/workflows/ci.yml` is the
template).
