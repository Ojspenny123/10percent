import "fake-indexeddb/auto";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { advanceWeeks } from "@/engine/turn";
import { createGame } from "@/engine/create";
import { fixtureCatalog } from "@/engine/fixture";
import { absWeek } from "@/engine/schedule";
import { backupsSettled, commitSlot, loadSlot, writeNewGame } from "@/lib/local/store";
import { openDb } from "@/lib/local/idb";
import { SaveConflictError } from "@/lib/save-diff";

const catalog = fixtureCatalog();
const realPut = IDBObjectStore.prototype.put;

async function wipe(): Promise<void> {
  await backupsSettled();
  const db = await openDb();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(["slots", "saves", "backups", "backupData", "meta"], "readwrite");
    for (const name of ["slots", "saves", "backups", "backupData", "meta"]) tx.objectStore(name).clear();
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

beforeEach(wipe);
afterEach(() => {
  IDBObjectStore.prototype.put = realPut;
});

/** Makes the nth put of the next commit fail, the way a full disk would. */
function failPut(which: number, name: string): void {
  let seen = 0;
  IDBObjectStore.prototype.put = function (this: IDBObjectStore, ...args: Parameters<IDBObjectStore["put"]>) {
    if (this.name === "slots" || this.name === "saves") {
      if (seen++ === which) throw new DOMException("The quota has been exceeded.", name);
    }
    return realPut.apply(this, args);
  } as typeof IDBObjectStore.prototype.put;
}

describe("saving under pressure", () => {
  it("100 interrupted saves leave either the last whole turn or the new whole turn, never a mix", async () => {
    let state = createGame({ agencyName: "Paper Lantern", era: "today", seed: 7, catalog });
    const saved = await writeNewGame(1, state);
    let version = 1;
    for (let round = 0; round < 100; round++) {
      const next = advanceWeeks(structuredClone(state), catalog, 1, { autoResolveEvents: true }).state;
      const mode = round % 3; // 0 slots put fails, 1 saves put fails, 2 clean
      if (mode < 2) failPut(mode, "QuotaExceededError");
      let ok = true;
      try {
        await commitSlot(saved.id, version, next);
      } catch {
        ok = false;
      }
      IDBObjectStore.prototype.put = realPut;
      const loaded = (await loadSlot(saved.id))!;
      if (ok) {
        version += 1;
        state = next;
        expect(loaded.saveVersion).toBe(version);
        expect(absWeek(loaded.state.date)).toBe(absWeek(state.date));
      } else {
        // The failed turn is gone completely; the version and the state still agree.
        expect(loaded.saveVersion).toBe(version);
        expect(absWeek(loaded.state.date)).toBe(absWeek(state.date));
        expect(loaded.state.agency.cash).toBe(state.agency.cash);
      }
    }
  }, 180_000);

  it("a full disk is reported as a failure, not as a save", async () => {
    const state = createGame({ agencyName: "Paper Lantern", era: "today", seed: 8, catalog });
    const saved = await writeNewGame(1, state);
    failPut(0, "QuotaExceededError");
    await expect(commitSlot(saved.id, 1, advanceWeeks(structuredClone(state), catalog, 1, { autoResolveEvents: true }).state)).rejects.toBeTruthy();
    IDBObjectStore.prototype.put = realPut;
    expect((await loadSlot(saved.id))!.saveVersion).toBe(1);
  });

  it("two tabs saving the same turn: one wins, the other is refused, and the turn is applied once", async () => {
    const state = createGame({ agencyName: "Paper Lantern", era: "today", seed: 9, catalog });
    const saved = await writeNewGame(1, state);
    const played = advanceWeeks(structuredClone(state), catalog, 1, { autoResolveEvents: true }).state;
    const results = await Promise.allSettled([commitSlot(saved.id, 1, played), commitSlot(saved.id, 1, played)]);
    expect(results.filter((row) => row.status === "fulfilled")).toHaveLength(1);
    const lost = results.find((row) => row.status === "rejected") as PromiseRejectedResult;
    expect(lost.reason).toBeInstanceOf(SaveConflictError);
    const loaded = (await loadSlot(saved.id))!;
    expect(loaded.saveVersion).toBe(2);
    expect(absWeek(loaded.state.date)).toBe(absWeek(state.date) + 1);
  });
});
