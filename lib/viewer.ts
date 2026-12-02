// getViewer(): who is looking, in three tiers. Server-only (reads the httpOnly cookie).
//   visitor — no valid session
//   account — signed in to Nookery, but not an approved Glåüm member
//   member  — signed in AND membership.status === "approved" (never "has a membership row")
// Reading cookies makes the calling page dynamic; the Nav avoids that by asking /auth/me instead.
import { cookies } from "next/headers";
import { readSession, SESSION_COOKIE } from "@/lib/session";

export type Viewer =
  | { tier: "visitor"; expired: boolean }
  | { tier: "account"; clerkUserId: string; name: string | null; avatar: string | null }
  | { tier: "member"; clerkUserId: string; name: string | null; avatar: string | null; role: string };

export async function getViewer(): Promise<Viewer> {
  const s = readSession((await cookies()).get(SESSION_COOKIE)?.value);
  if (s.status !== "ok") return { tier: "visitor", expired: s.status === "expired" };
  const { clerkUserId, name, avatar, membership } = s.data;
  if (membership?.status === "approved") {
    return { tier: "member", clerkUserId, name, avatar, role: membership.role };
  }
  return { tier: "account", clerkUserId, name, avatar };
}
