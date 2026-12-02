"use client";

import { useEffect, useState } from "react";

// Shown when the sign-in handoff sends the visitor back to /?auth=failed (or =unavailable).
// Reads the query on the client so pages stay static; the param is stripped from the address bar once read.
const messages: Record<string, string> = {
  failed: "Sign in didn't work. Please try again.",
  unavailable: "Sign in isn't available right now.",
};

export function AuthNotice() {
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    const url = new URL(window.location.href);
    const key = url.searchParams.get("auth");
    if (!key || !(key in messages)) return;
    url.searchParams.delete("auth");
    window.history.replaceState(null, "", url.pathname + url.search + url.hash);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- one-time read of the URL after mount
    setMsg(messages[key]);
  }, []);

  if (!msg) return null;
  return (
    <div role="alert" className="fixed top-[4.5rem] left-1/2 z-40 -translate-x-1/2 rounded border border-gold/60 bg-plum-deep px-4 py-2 text-cream shadow-lg">
      <span>{msg}</span>
      <button type="button" aria-label="Dismiss" className="ml-4 text-gold hover:text-cream" onClick={() => setMsg(null)}>
        ×
      </button>
    </div>
  );
}
