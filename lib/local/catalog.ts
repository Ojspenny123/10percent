import type { Catalog } from "@/engine/types";
import { metaGet, metaSet } from "@/lib/local/idb";

const KEY = "catalog";
/** The actor list barely changes. A device looks again once a day. */
const FRESH_MS = 24 * 60 * 60_000;

type Held = { fetchedAt: number; catalog: Catalog };
let loaded: Promise<Catalog> | null = null;

async function download(): Promise<Catalog> {
  // A plain file made at build time. The server route is the fallback.
  let response: Response | null = null;
  let offline = false;
  for (const url of ["/catalog.json", "/api/catalog"]) {
    try {
      const attempt = await fetch(url, { cache: "no-cache" });
      if (attempt.ok) {
        response = attempt;
        break;
      }
    } catch {
      offline = true;
    }
  }
  if (!response) {
    throw new Error(
      offline
        ? "The actor list could not be downloaded. The first visit on a device needs a connection. Check it and try again."
        : "The actor list could not be downloaded. Try again in a minute.",
    );
  }
  const catalog = (await response.json()) as Catalog;
  if (!catalog.actors?.length) throw new Error("The actor list came back empty.");
  try {
    await metaSet(KEY, { fetchedAt: Date.now(), catalog } satisfies Held);
  } catch (error) {
    console.error("[catalog] could not keep a copy on this device", error);
  }
  return catalog;
}

async function read(): Promise<Catalog> {
  let held: Held | undefined;
  try {
    held = await metaGet<Held>(KEY);
  } catch {
    held = undefined;
  }
  if (held?.catalog?.actors?.length) {
    // Play from the copy on the device. A stale one is refreshed quietly for next time.
    if (Date.now() - held.fetchedAt > FRESH_MS) void download().catch(() => {});
    return held.catalog;
  }
  return download();
}

/** The actors and directors, from the device if it has them. Only the very first visit needs the network. */
export function getCatalog(): Promise<Catalog> {
  if (!loaded) {
    loaded = read();
    loaded.catch(() => {
      loaded = null;
    });
  }
  return loaded;
}
