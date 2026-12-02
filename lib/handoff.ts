// Sign-in handoff with Nookery (Clerk). Contract: Nookery docs/domains.md → "Linked sites".
// PKCE: the S256 challenge goes to /api/sso/start, the verifier only to /api/sso/exchange (server to server).
import { createHash, randomBytes } from "node:crypto";

export const LINKED_SITE_SECRET_ENV = "LINKED_SITE_SECRET";

/** Where Nookery lives. Override only for a local Nookery dev server. */
export function nookeryOrigin(): string {
  return (process.env.NOOKERY_ORIGIN || "https://www.nookery.io").replace(/\/+$/, "");
}

/** Nookery's own sign-out page (Chanté's choice whether to offer it; see Nav). */
export function nookerySignOutUrl(): string {
  return `${nookeryOrigin()}/sign-out`;
}

/**
 * Nookery only redirects to an exact allowlisted callback: https://glaum.ca/auth/callback or the www twin
 * (no query, no trailing slash). The host must match the one the visitor is on so the handoff cookie comes back.
 * AUTH_CALLBACK_URL overrides this for local dev (Nookery's allowlist must then include it).
 */
export function callbackUrl(host: string | null): string {
  const override = process.env.AUTH_CALLBACK_URL;
  if (override) return override;
  return host?.toLowerCase().startsWith("www.") ? "https://www.glaum.ca/auth/callback" : "https://glaum.ca/auth/callback";
}

export function handoffConfigured(): boolean {
  return !!process.env[LINKED_SITE_SECRET_ENV] && (process.env.GLAUM_SESSION_SECRET?.length ?? 0) >= 32;
}

export function newState(): string {
  return randomBytes(32).toString("base64url");
}
/** RFC 7636 verifier: 32 random bytes → 43 base64url chars. */
export function newVerifier(): string {
  return randomBytes(32).toString("base64url");
}
export function challengeFor(verifier: string): string {
  return createHash("sha256").update(verifier).digest("base64url");
}

/** Only same-site relative paths survive as a post-login destination (no open redirect). */
export function safeNext(value: string | null | undefined): string {
  if (!value || value.length > 300) return "/";
  if (!value.startsWith("/") || value.startsWith("//") || value.includes("\\") || /[\u0000-\u001f]/.test(value)) return "/";
  if (value.startsWith("/auth/")) return "/";
  return value;
}

export type ExchangeResult = {
  clerkUserId: string;
  name: string | null;
  imageUrl: string | null;
  membership: { status: string | null; role: string } | null;
};

export type ExchangeOutcome =
  | { ok: true; person: ExchangeResult }
  | { ok: false; retryable: boolean }; // retryable = Nookery 500: the code is already consumed, restart the handoff

/** Burn a code we will not use (state mismatch): a wrong but well-formed verifier consumes it on Nookery's side. */
export async function burnCode(code: string): Promise<void> {
  await exchangeCode(code, newVerifier());
}

/** Server-to-server code exchange; never logs the code, verifier or secret. Never retry the same code. */
export async function exchangeCode(code: string, verifier: string): Promise<ExchangeOutcome> {
  const secret = process.env[LINKED_SITE_SECRET_ENV];
  if (!secret) return { ok: false, retryable: false };
  try {
    const res = await fetch(`${nookeryOrigin()}/api/sso/exchange`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-linked-site-secret": secret },
      body: JSON.stringify({ code, code_verifier: verifier }),
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) {
      console.warn(`[auth] Nookery exchange refused: HTTP ${res.status}`);
      return { ok: false, retryable: res.status === 500 };
    }
    const j = (await res.json()) as Partial<ExchangeResult>;
    if (typeof j.clerkUserId !== "string" || !j.clerkUserId) return { ok: false, retryable: false };
    const m = j.membership;
    return { ok: true, person: {
      clerkUserId: j.clerkUserId,
      name: typeof j.name === "string" ? j.name : null,
      imageUrl: typeof j.imageUrl === "string" && j.imageUrl.startsWith("https://") ? j.imageUrl : null,
      membership: m && typeof m.role === "string" ? { status: typeof m.status === "string" ? m.status : null, role: m.role } : null,
    } };
  } catch {
    console.warn("[auth] Nookery exchange failed (network/timeout)");
    return { ok: false, retryable: false };
  }
}
