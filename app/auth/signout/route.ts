import { NextResponse, type NextRequest } from "next/server";
import { safeNext } from "@/lib/handoff";
import { SESSION_COOKIE } from "@/lib/session";

export const dynamic = "force-dynamic";

// POST /auth/signout — clears glaum.ca's own session. POST + SameSite=Lax means another site cannot
// sign a visitor out. This does not sign them out of Nookery (the Nav links to Nookery's sign-out page).
export async function POST(req: NextRequest) {
  const form = await req.formData().catch(() => null);
  const next = safeNext(typeof form?.get("next") === "string" ? (form?.get("next") as string) : "/");
  const res = NextResponse.redirect(new URL(next, req.nextUrl.origin), 303);
  res.cookies.delete(SESSION_COOKIE);
  res.headers.set("Cache-Control", "no-store");
  return res;
}
