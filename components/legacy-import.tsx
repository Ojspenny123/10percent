"use client";

import { useEffect, useState } from "react";
import { buttonClass } from "@/components/ui";
import { formatDate, money } from "@/lib/format";
import { decodeBackupFile } from "@/lib/local/file";
import { getActive, listSummaries, metaGet, metaSet, openSlot, firstFreeSlot, writeNewGame, changed } from "@/lib/local/store";
import type { SlotSummary } from "@/lib/local/types";

const DONE = "legacy-imported";

/**
 * Before saves moved onto devices they sat on the server. This offers to copy them across, once.
 * The server copies are only read, never changed or deleted.
 */
export function LegacyImport() {
  const [found, setFound] = useState<SlotSummary[]>([]);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    let live = true;
    (async () => {
      try {
        const [response, done] = await Promise.all([fetch("/api/save/slots", { cache: "no-store" }), metaGet<string[]>(DONE)]);
        if (!response.ok) return;
        const rows = (await response.json()) as SlotSummary[];
        const seen = new Set(done ?? []);
        if (live) setFound(rows.filter((row) => !seen.has(row.id)));
      } catch {
        // Offline or the server copy is unreachable: nothing to offer.
      }
    })();
    return () => {
      live = false;
    };
  }, []);

  if (!found.length && !message) return null;

  async function copyAcross() {
    setBusy(true);
    setMessage("");
    let copied = 0;
    const failed: string[] = [];
    let newest: { id: string; savedAt: string } | null = null;
    const done = new Set((await metaGet<string[]>(DONE)) ?? []);
    for (const row of found) {
      try {
        const response = await fetch(`/api/save/export?id=${encodeURIComponent(row.id)}`, { cache: "no-store" });
        if (!response.ok) throw new Error(String(response.status));
        const state = await decodeBackupFile(new Uint8Array(await response.arrayBuffer()));
        const used = (await listSummaries()).map((slot) => slot.slot);
        const slot = used.includes(row.slot) ? firstFreeSlot(used) : row.slot;
        if (!slot) throw new Error("full");
        const saved = await writeNewGame(slot, state, "imported");
        done.add(row.id);
        copied += 1;
        if (!newest || row.savedAt > newest.savedAt) newest = { id: saved.id, savedAt: row.savedAt };
      } catch (error) {
        console.error("[legacy-import]", row.id, error);
        failed.push(row.agencyName);
      }
    }
    await metaSet(DONE, [...done]);
    if (newest && !getActive()) await openSlot(newest.id);
    changed();
    setFound(found.filter((row) => failed.includes(row.agencyName)));
    setBusy(false);
    setMessage(
      failed.length
        ? `Copied ${copied}. ${failed.join(", ")} would not copy. ${failed.length === found.length ? "All five slots may be full." : ""} Try again.`
        : `Copied ${copied} ${copied === 1 ? "save" : "saves"} onto this device. They are now in the list below.`,
    );
  }

  return (
    <section className="mt-6 border-l-4 border-pop bg-wash px-5 py-4" aria-live="polite">
      {found.length ? (
        <>
          <h2 className="text-xl font-black tracking-tight">Your saves are still on the old server copy</h2>
          <p className="mt-1 text-sm text-muted">Saves now live on this device. Copy yours across once and carry on here. The server copy is left as it is.</p>
          <ul className="mt-3 text-sm">
            {found.map((row) => (
              <li key={row.id}>
                <span className="font-semibold">{row.agencyName}</span>, {formatDate({ year: row.year, week: row.week })}, {money(row.cash)}, {row.roster} on the roster
              </li>
            ))}
          </ul>
          <button type="button" onClick={copyAcross} disabled={busy} className={`${buttonClass()} mt-3`}>
            {busy ? "Copying…" : found.length === 1 ? "Copy it to this device" : `Copy all ${found.length} to this device`}
          </button>
        </>
      ) : null}
      {message ? <p className="mt-2 text-sm font-semibold">{message}</p> : null}
    </section>
  );
}
