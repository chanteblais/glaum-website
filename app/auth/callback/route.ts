import { timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";
import { burnCode, exchangeCode, safeNext } from "@/lib/handoff";
import { cookieBase, createSessionToken, HANDOFF_COOKIE, SESSION_COOKIE, SESSION_COOKIE_TTL_S, verify } from "@/lib/session";

export const dynamic = "force-dynamic";

type Handoff = { state: string; verifier: string; next: string; exp: number; retried?: boolean };

// Best-effort per-instance throttle: junk callbacks must not hammer Nookery's exchange endpoint.
const hits = new Map<string, { n: number; reset: number }>();
function throttled(ip: string): boolean {
  const now = Date.now();
  if (hits.size > 500) for (const [k, v] of hits) if (v.reset < now) hits.delete(k);
  const h = hits.get(ip);
  if (!h || h.reset < now) {
    hits.set(ip, { n: 1, reset: now + 60_000 });
    return false;
  }
  return ++h.n > 10;
}

function same(a: string, b: string): boolean {
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

// GET /auth/callback?code&state — step 2. The state check is FIRST (login-CSRF defence); nothing else
// runs, and Nookery is never contacted, unless the returned state equals the one in our own cookie.
export async function GET(req: NextRequest) {
  const fail = (why: string) => {
    const res = NextResponse.redirect(new URL(`/?auth=${why}`, req.nextUrl.origin), 303);
    res.cookies.delete(HANDOFF_COOKIE); // single use: a failed attempt burns the cookie too
    res.headers.set("Cache-Control", "no-store");
    res.headers.set("Referrer-Policy", "no-referrer");
    return res;
  };

  const returnedState = req.nextUrl.searchParams.get("state");
  const code = req.nextUrl.searchParams.get("code");
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "unknown";
  const handoff = verify<Handoff>(req.cookies.get(HANDOFF_COOKIE)?.value, "handoff");
  if (!handoff || !returnedState || !same(returnedState, handoff.state) || handoff.exp < Date.now()) {
    // Login-CSRF defence: the code is not ours to use. Burn it with a throwaway well-formed verifier so a
    // planted link cannot be redeemed later, then land on a clean URL. (Throttled like any exchange call.)
    if (code && code.length <= 200 && !throttled(ip)) await burnCode(code);
    return fail("failed");
  }

  if (!code || code.length > 200 || throttled(ip)) return fail("failed");

  const outcome = await exchangeCode(code, handoff.verifier);
  if (!outcome.ok) {
    // Nookery 500 means the code was already consumed: restart the handoff (once), never retry the code.
    if (outcome.retryable && !handoff.retried) {
      const res = NextResponse.redirect(new URL(`/auth/start?r=1&next=${encodeURIComponent(handoff.next)}`, req.nextUrl.origin), 303);
      res.cookies.delete(HANDOFF_COOKIE);
      res.headers.set("Cache-Control", "no-store");
      res.headers.set("Referrer-Policy", "no-referrer");
      return res;
    }
    return fail("failed");
  }
  const person = outcome.person;

  const token = createSessionToken({
    clerkUserId: person.clerkUserId,
    name: person.name,
    avatar: person.imageUrl,
    membership: person.membership,
  });
  if (!token) return fail("failed");

  // Redirect to a clean URL so the one-time code leaves the address bar immediately.
  const res = NextResponse.redirect(new URL(safeNext(handoff.next), req.nextUrl.origin), 303);
  res.cookies.set(SESSION_COOKIE, token, { ...cookieBase, maxAge: SESSION_COOKIE_TTL_S });
  res.cookies.delete(HANDOFF_COOKIE);
  res.headers.set("Cache-Control", "no-store");
  res.headers.set("Referrer-Policy", "no-referrer");
  return res;
}
