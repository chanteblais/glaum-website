"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";

type Me =
  | { enabled: false }
  | { enabled: true; tier: "visitor"; expired: boolean }
  | { enabled: true; tier: "account" | "member"; name: string | null; avatar: string | null; nookerySignOut: string };

// Nav's sign-in slot. Asks /auth/me so every page stays static. Renders nothing until the answer
// arrives (no flash of "Sign in" for someone who is signed in) and nothing at all if auth is not configured.
export function AccountSlot({ onNavigate }: { onNavigate?: () => void }) {
  const [me, setMe] = useState<Me | null>(null);
  const [menu, setMenu] = useState(false);
  const path = usePathname();

  useEffect(() => {
    let live = true;
    fetch("/auth/me", { cache: "no-store" })
      .then((r) => (r.ok ? (r.json() as Promise<Me>) : null))
      .then((m) => {
        if (!live || !m) return;
        // A session older than 24 h re-runs the handoff once per tab. If Nookery has signed them out
        // they land on Nookery's sign-in page, so we never loop: the flag is set before leaving.
        if (m.enabled && m.tier === "visitor" && m.expired && !sessionStorage.getItem("glaum_rehandoff")) {
          sessionStorage.setItem("glaum_rehandoff", "1");
          window.location.assign(`/auth/start?next=${encodeURIComponent(window.location.pathname)}`);
          return;
        }
        setMe(m);
      })
      .catch(() => {});
    return () => {
      live = false;
    };
  }, []);

  if (!me || !me.enabled) return null;

  const cls = "font-tokyo text-lg text-cream hover:text-gold transition-colors";

  if (me.tier === "visitor") {
    return (
      <a href={`/auth/start?next=${encodeURIComponent(path || "/")}`} className={cls} onClick={onNavigate}>
        Sign in
      </a>
    );
  }

  const label = me.name || "Glåümer";
  return (
    <div className="relative">
      <button
        type="button"
        aria-expanded={menu}
        className={`${cls} flex items-center gap-2`}
        onClick={() => setMenu((v) => !v)}
      >
        {me.avatar && (
          // eslint-disable-next-line @next/next/no-img-element -- remote Clerk avatar; not worth an images allowlist
          <img src={me.avatar} alt="" className="h-7 w-7 rounded-full border border-gold/60 object-cover" />
        )}
        <span className="max-w-[10rem] truncate">{label}</span>
      </button>
      {menu && (
        <div className="absolute right-0 mt-3 min-w-44 rounded border border-gold/40 bg-plum-deep p-3 space-y-3 shadow-lg">
          <form method="post" action="/auth/signout">
            <input type="hidden" name="next" value={path || "/"} />
            <button type="submit" className={cls}>Sign out</button>
          </form>
          <a href={me.nookerySignOut} className="block text-sm text-cream/70 hover:text-gold transition-colors">
            Sign out of Nookery
          </a>
        </div>
      )}
    </div>
  );
}
