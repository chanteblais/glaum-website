// glaum.ca's own signed session cookie (HMAC-SHA256, no dependencies). Server-only.
// The cookie is httpOnly, so page scripts never see it; /auth/me exposes just the display bits.
import { createHmac, timingSafeEqual } from "node:crypto";

export const SESSION_SECRET_ENV = "GLAUM_SESSION_SECRET";
/** A session is honoured for 24 h from issuedAt, then the handoff is re-run. */
export const SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;
/** The cookie itself lingers longer so an expired one can be told apart from "never signed in". */
export const SESSION_COOKIE_TTL_S = 30 * 24 * 60 * 60;

export type Membership = { status: string | null; role: string } | null;

export type SessionData = {
  clerkUserId: string;
  name: string | null;
  avatar: string | null;
  membership: Membership;
  issuedAt: number; // ms since epoch
};

export function sessionSecret(): string | null {
  const s = process.env[SESSION_SECRET_ENV];
  return s && s.length >= 32 ? s : null;
}

function mac(body: string, secret: string, purpose: string): string {
  return createHmac("sha256", secret).update(`${purpose}.${body}`).digest("base64url");
}

/** body.signature, where body is base64url(JSON). `purpose` keeps session and handoff cookies from being swapped. */
export function sign(payload: object, purpose: string): string | null {
  const secret = sessionSecret();
  if (!secret) return null;
  const body = Buffer.from(JSON.stringify(payload)).toString("base64url");
  return `${body}.${mac(body, secret, purpose)}`;
}

export function verify<T>(token: string | undefined, purpose: string): T | null {
  const secret = sessionSecret();
  if (!secret || !token) return null;
  const dot = token.indexOf(".");
  if (dot < 1) return null;
  const body = token.slice(0, dot);
  const given = Buffer.from(token.slice(dot + 1));
  const want = Buffer.from(mac(body, secret, purpose));
  if (given.length !== want.length || !timingSafeEqual(given, want)) return null;
  try {
    return JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as T;
  } catch {
    return null;
  }
}

/** `__Host-` cookies need Secure + path=/, so they only apply off localhost. */
const secureCookies = process.env.NODE_ENV === "production";
export const SESSION_COOKIE = secureCookies ? "__Host-glaum_session" : "glaum_session";
export const HANDOFF_COOKIE = secureCookies ? "__Host-glaum_handoff" : "glaum_handoff";

export const cookieBase = {
  httpOnly: true,
  secure: secureCookies,
  sameSite: "lax" as const,
  path: "/",
};

export function createSessionToken(data: Omit<SessionData, "issuedAt">): string | null {
  return sign({ ...data, issuedAt: Date.now() } satisfies SessionData, "session");
}

export type ReadSession =
  | { status: "ok"; data: SessionData }
  | { status: "expired" }
  | { status: "none" };

export function readSession(token: string | undefined): ReadSession {
  const data = verify<SessionData>(token, "session");
  if (!data || typeof data.issuedAt !== "number" || typeof data.clerkUserId !== "string") {
    return { status: "none" };
  }
  const age = Date.now() - data.issuedAt;
  if (age < 0 || age > SESSION_MAX_AGE_MS) return { status: "expired" };
  return { status: "ok", data };
}
