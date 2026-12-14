"use client";

import { recordEvent } from "@/lib/trail";
import { createContext, Suspense, useContext, useEffect, useMemo, useState, useSyncExternalStore } from "react";
import { usePathname, useRouter, useSearchParams, useParams } from "next/navigation";
import type { Catalog } from "@/engine/types";
import { Edition } from "@/components/press";
import { getCatalog } from "@/lib/local/catalog";
import { registerNavigator } from "@/lib/local/nav";
import { getActive, getRevision, initStore, listBackups, listSummaries, subscribe, watchOtherTabs } from "@/lib/local/store";
import type { BackupSummary, LoadedSlot, SlotSummary } from "@/lib/local/types";

type Boot = { phase: "loading" } | { phase: "ready" } | { phase: "failed"; message: string };

/** After this long we say it is slow, and after the second we stop waiting. */
export const SLOW_AFTER_MS = 10_000;
export const GIVE_UP_AFTER_MS = 30_000;

const BootContext = createContext<Boot>({ phase: "loading" });
const CatalogContext = createContext<Catalog | null>(null);

/** Opens the device's storage once, then shows the game. Nothing in here needs the server. */
export function LocalGame({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [boot, setBoot] = useState<Boot>({ phase: "loading" });
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    registerNavigator((url) => {
      const here = window.location.pathname;
      const target = new URL(url, window.location.origin);
      if (target.pathname === here) router.replace(url);
      else router.push(url);
    });
    return () => registerNavigator(null);
  }, [router]);

  useEffect(() => {
    let cancelled = false;
    recordEvent("boot_started");
    // Once we have given up, a late answer is ignored so it cannot start a second session. Trying again reloads the page.
    let gaveUp = false;
    const slowTimer = setTimeout(() => !cancelled && setSlow(true), SLOW_AFTER_MS);
    const stopTimer = setTimeout(() => {
      if (cancelled) return;
      gaveUp = true;
      recordEvent("boot_failed", "timeout");
      setBoot((now) => (now.phase === "loading" ? { phase: "failed", message: "Opening the saves took longer than 30 seconds. Nothing has been changed or deleted." } : now));
    }, GIVE_UP_AFTER_MS);
    initStore().then(
      () => {
        clearTimeout(slowTimer);
        clearTimeout(stopTimer);
        if (!cancelled && !gaveUp) {
          recordEvent("app_ready");
          setBoot({ phase: "ready" });
        }
      },
      (error: unknown) => {
        clearTimeout(slowTimer);
        clearTimeout(stopTimer);
        recordEvent("boot_failed", error instanceof Error ? error.name : "unknown");
        if (!cancelled && !gaveUp) setBoot({ phase: "failed", message: error instanceof Error ? error.message : "The saves on this device could not be opened." });
      },
    );
    // Ask the browser not to clear the saves when space runs short.
    try {
      void navigator.storage?.persist?.();
    } catch {
      // Not offered here.
    }
    const stop = watchOtherTabs();
    return () => {
      cancelled = true;
      clearTimeout(slowTimer);
      clearTimeout(stopTimer);
      stop();
    };
  }, []);

  if (boot.phase === "loading") {
    return (
      <>
        <Edition kind="open" quick headline="Opening the office" />
        {slow ? (
          <p role="status" className="fixed inset-x-0 bottom-6 mx-auto max-w-md rounded-[14px] border border-line bg-white px-4 py-3 text-center text-sm shadow-lg">
            This is taking longer than usual. Your saves are on this device and are not being changed. If nothing happens soon you will be able to try again.
          </p>
        ) : null}
      </>
    );
  }
  if (boot.phase === "failed") {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <h1 className="text-4xl font-black tracking-tight">The saves on this device would not open</h1>
        <p className="mt-3 text-muted">{boot.message}</p>
        <p className="mt-2 text-sm text-muted">Trying again only reloads the page. It keeps every save and backup on this device and starts nothing new.</p>
        <button type="button" onClick={() => window.location.reload()} className="mt-6 bg-accent px-4 py-2 text-sm font-medium text-white">
          Try again
        </button>
      </main>
    );
  }
  return <BootContext.Provider value={boot}>{children}</BootContext.Provider>;
}

/** The save that is open, or null. Changes every time the game saves. */
export function useActive(): LoadedSlot | null {
  return useSyncExternalStore(subscribe, getActive, () => null);
}

/** Bumps whenever any save or backup changes. */
function useRevision(): number {
  return useSyncExternalStore(subscribe, getRevision, () => 0);
}

export function useSlots(): SlotSummary[] | null {
  const revision = useRevision();
  const [slots, setSlots] = useState<SlotSummary[] | null>(null);
  useEffect(() => {
    let live = true;
    listSummaries().then((rows) => live && setSlots(rows), () => live && setSlots([]));
    return () => {
      live = false;
    };
  }, [revision]);
  return slots;
}

export function useBackups(): BackupSummary[] | null {
  const revision = useRevision();
  const [rows, setRows] = useState<BackupSummary[] | null>(null);
  useEffect(() => {
    let live = true;
    listBackups().then((list) => live && setRows(list), () => live && setRows([]));
    return () => {
      live = false;
    };
  }, [revision]);
  return rows;
}

/** The actor list. Pages inside the office are only drawn once it is here. */
export function useCatalog(): Catalog {
  const catalog = useContext(CatalogContext);
  if (!catalog) throw new Error("The actor list is not loaded yet.");
  return catalog;
}

/** Wraps the office: needs an open save and the actor list. */
export function OfficeGate({ children }: { children: (active: LoadedSlot) => React.ReactNode }) {
  const router = useRouter();
  const active = useActive();
  const [catalog, setCatalog] = useState<Catalog | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!active) router.replace("/");
  }, [active, router]);

  useEffect(() => {
    let live = true;
    getCatalog().then(
      (loaded) => live && setCatalog(loaded),
      (error: unknown) => live && setFailure(error instanceof Error ? error.message : "The actor list did not load."),
    );
    return () => {
      live = false;
    };
  }, [attempt]);

  if (failure) {
    return (
      <main className="mx-auto max-w-xl px-4 py-16">
        <h1 className="text-4xl font-black tracking-tight">The actor list did not load</h1>
        <p className="mt-3 text-muted">The first visit on a device downloads it once. {failure} Check the connection and try again. Your saves are fine.</p>
        <button
          type="button"
          onClick={() => {
            setFailure(null);
            setAttempt((n) => n + 1);
          }}
          className="mt-6 bg-accent px-4 py-2 text-sm font-medium text-white"
        >
          Try again
        </button>
      </main>
    );
  }
  if (!active || !catalog) return <Edition kind="open" quick headline="Opening the office" />;
  return <CatalogContext.Provider value={catalog}>{children(active)}</CatalogContext.Provider>;
}

/** The page's query string as a plain object, like the server's searchParams. */
export function useQuery(): Record<string, string | undefined> {
  const params = useSearchParams();
  return useMemo(() => Object.fromEntries(params.entries()), [params]);
}

/** The page's route parameters, like the server's params. */
export function useRouteParams<T extends Record<string, string>>(): T {
  return useParams() as unknown as T;
}

export { Suspense, usePathname };
