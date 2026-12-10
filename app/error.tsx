"use client";

import { useEffect, useState } from "react";

/** What a tab sees when the site has been updated underneath it. */
const STALE = /ChunkLoadError|Loading chunk|Failed to find Server Action|dynamically imported module|unexpected response was received/i;
const RELOADED = "tenpercent_reloaded_at";

export default function ErrorPage({ error }: { error: Error & { digest?: string }; reset: () => void }) {
  const [reloading] = useState(() => {
    if (typeof window === "undefined" || !STALE.test(`${error.name} ${error.message}`)) return false;
    try {
      // One automatic reload a minute at most, so a real fault cannot loop.
      if (Date.now() - Number(sessionStorage.getItem(RELOADED) || 0) < 60_000) return false;
      sessionStorage.setItem(RELOADED, String(Date.now()));
      return true;
    } catch {
      return false;
    }
  });
  useEffect(() => {
    if (reloading) window.location.reload();
  }, [reloading]);

  if (reloading) return <main className="mx-auto max-w-xl px-4 py-16">The game has been updated. Reloading.</main>;
  return (
    <main className="mx-auto max-w-xl px-4 py-16">
      <h1 className="font-black tracking-tight text-4xl">Something in the office broke</h1>
      <p className="mt-3 text-muted">
        This page did not load. It is usually a brief hiccup: the game was just updated, or the database was slow to
        answer. Your saved weeks are safe. Reload to carry on.
      </p>
      <button type="button" onClick={() => window.location.reload()} className="mt-6 bg-accent px-4 py-2 text-sm font-medium text-white">
        Reload the page
      </button>
      {error.digest ? (
        <p className="mt-6 text-sm text-muted">
          If it keeps happening, search the host&apos;s function logs for <code>{error.digest}</code>.
        </p>
      ) : null}
    </main>
  );
}
