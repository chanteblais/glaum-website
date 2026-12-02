import { NextResponse, type NextRequest } from "next/server";
import { callbackUrl, challengeFor, handoffConfigured, newState, newVerifier, nookeryOrigin, safeNext } from "@/lib/handoff";
import { cookieBase, HANDOFF_COOKIE, sign } from "@/lib/session";

export const dynamic = "force-dynamic";

// GET /auth/start?next=/path — step 1 of the Nookery handoff. Keeps state + PKCE verifier in a short-lived
// httpOnly cookie, then sends the browser to Nookery. Only the state and the S256 challenge go in the URL.
export async function GET(req: NextRequest) {
  const next = safeNext(req.nextUrl.searchParams.get("next"));
  if (!handoffConfigured()) return NextResponse.redirect(new URL("/?auth=unavailable", req.nextUrl.origin), 303);

  const state = newState();
  const verifier = newVerifier();
  const token = sign({ state, verifier, next, exp: Date.now() + 15 * 60_000, retried: req.nextUrl.searchParams.get("r") === "1" }, "handoff");
  if (!token) return NextResponse.redirect(new URL("/?auth=unavailable", req.nextUrl.origin), 303);

  const target = new URL(`${nookeryOrigin()}/api/sso/start`);
  target.searchParams.set("return", callbackUrl(req.headers.get("host")));
  target.searchParams.set("state", state);
  target.searchParams.set("code_challenge", challengeFor(verifier));
  target.searchParams.set("code_challenge_method", "S256");

  const res = NextResponse.redirect(target, 303);
  // 15 min: the visitor may have to sign in to Nookery first.
  res.cookies.set(HANDOFF_COOKIE, token, { ...cookieBase, maxAge: 15 * 60 });
  res.headers.set("Cache-Control", "no-store");
  return res;
}
