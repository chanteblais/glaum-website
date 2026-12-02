import { NextResponse } from "next/server";
import { handoffConfigured } from "@/lib/handoff";
import { getViewer } from "@/lib/viewer";
import { nookerySignOutUrl } from "@/lib/handoff";

export const dynamic = "force-dynamic";

// GET /auth/me — display-only view of the viewer for the Nav, so the pages themselves stay static.
// Never returns the clerkUserId or anything secret.
export async function GET() {
  const enabled = handoffConfigured();
  const v = enabled ? await getViewer() : ({ tier: "visitor", expired: false } as const);
  const body =
    v.tier === "visitor"
      ? { enabled, tier: v.tier, expired: v.expired }
      : { enabled, tier: v.tier, name: v.name, avatar: v.avatar, nookerySignOut: nookerySignOutUrl() };
  return NextResponse.json(body, { headers: { "Cache-Control": "no-store" } });
}
