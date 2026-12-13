import "fake-indexeddb/auto";
import { beforeEach, describe, expect, it } from "vitest";
import { advanceWeeks } from "@/engine/turn";
import { createGame } from "@/engine/create";
import { fixtureCatalog } from "@/engine/fixture";
import type { GameState } from "@/engine/types";
import { decodeBackup, encodeBackup } from "@/lib/backup";
import { decodeBackupFile, encodeBackupFile } from "@/lib/local/file";
import { SaveConflictError } from "@/lib/save-diff";
import {
  BACKUPS_KEPT,
  backupsSettled,
  commitSlot,
  copySlot,
  deleteSlot,
  exportSlot,
  getActive,
  listBackups,
  listSummaries,
  loadSlot,
  openSlot,
  readBackup,
  restoreFile,
  writeNewGame,
} from "@/lib/local/store";
import { metaGet, metaSet, openDb } from "@/lib/local/idb";

const catalog = fixtureCatalog();

function fresh(seed = 7, name = "Paper Lantern"): GameState {
  return createGame({ agencyName: name, era: "today", seed, catalog });
}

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

describe("saves kept on the device", () => {
  it("writes a new game and reads it back as the same state", async () => {
    const state = fresh();
    const saved = await writeNewGame(1, state);
    const loaded = await loadSlot(saved.id);
    expect(loaded?.saveVersion).toBe(1);
    expect(loaded!.state.agency.name).toBe(state.agency.name);
    expect(loaded!.state.clients).toHaveLength(state.clients.length);
    // Loading brings an older save up to date, and doing it twice changes nothing more.
    const again = await commitSlot(saved.id, 1, loaded!.state);
    const reloaded = await loadSlot(saved.id);
    expect(again.saveVersion).toBe(2);
    expect(JSON.parse(JSON.stringify(reloaded!.state))).toEqual(JSON.parse(JSON.stringify(loaded!.state)));
    expect((await listSummaries()).map((row) => row.agencyName)).toEqual(["Paper Lantern"]);
  });

  it("moves the version on with each save and refuses a stale one", async () => {
    const state = fresh();
    const saved = await writeNewGame(1, state);
    const played = advanceWeeks(structuredClone(state), catalog, 2, { autoResolveEvents: false }).state;
    const first = await commitSlot(saved.id, 1, played);
    expect(first.saveVersion).toBe(2);
    await expect(commitSlot(saved.id, 1, played)).rejects.toBeInstanceOf(SaveConflictError);
    const loaded = await loadSlot(saved.id);
    expect(loaded?.saveVersion).toBe(2);
    expect(loaded?.week).toBe(played.date.week);
  });

  it("opens a save and keeps the open copy in step with what is saved", async () => {
    const state = fresh();
    const saved = await writeNewGame(1, state);
    await openSlot(saved.id);
    const played = advanceWeeks(structuredClone(state), catalog, 1, { autoResolveEvents: false }).state;
    await commitSlot(saved.id, 1, played);
    expect(getActive()?.saveVersion).toBe(2);
    expect(getActive()?.state.date).toEqual(played.date);
  });

  it("keeps a copy of the version it replaces, at most one every half hour", async () => {
    const saved = await writeNewGame(1, fresh());
    let state = (await loadSlot(saved.id))!.state;
    let version = 1;
    for (let i = 0; i < 4; i += 1) {
      state = advanceWeeks(structuredClone(state), catalog, 1, { autoResolveEvents: false }).state;
      version = (await commitSlot(saved.id, version, state)).saveVersion;
    }
    await backupsSettled();
    const autos = (await listBackups()).filter((row) => row.reason === "auto");
    expect(autos).toHaveLength(1);
    expect(BACKUPS_KEPT).toBeGreaterThanOrEqual(1);
  });

  it("keeps what was in a slot when a new game takes it, and when it is deleted", async () => {
    const first = await writeNewGame(1, fresh(1, "First"));
    await writeNewGame(1, fresh(2, "Second"));
    expect((await listSummaries()).map((row) => row.agencyName)).toEqual(["Second"]);
    const second = (await listSummaries())[0]!;
    await deleteSlot(second.id);
    expect(await listSummaries()).toHaveLength(0);
    const kept = await listBackups();
    expect(kept.map((row) => `${row.reason}:${row.agencyName}`).sort()).toEqual(["deleted:Second", "replaced:First"]);
    // The copy of a deleted slot is a real backup file.
    const copy = await readBackup(kept.find((row) => row.agencyName === "First")!.id);
    expect((await decodeBackupFile(copy!.data)).agency.name).toBe("First");
    expect(first.id).not.toBe(second.id);
  });

  it("copies into the next free slot and says so when all five are full", async () => {
    const saved = await writeNewGame(1, fresh());
    const copy = await copySlot(saved.id, 1);
    expect(copy.slot).toBe(2);
    for (let slot = 3; slot <= 5; slot += 1) await writeNewGame(slot, fresh(slot, `Agency ${slot}`));
    await expect(copySlot(saved.id, 1)).rejects.toThrow(/five slots are full/);
  });

  it("exports a file the old server code can read, and restores one into a free slot", async () => {
    const state = fresh();
    const saved = await writeNewGame(1, state);
    const file = await exportSlot(saved.id);
    const viaServer = decodeBackup(Buffer.from(file!.data));
    expect(viaServer.agency.name).toBe("Paper Lantern");
    // A file made by the server code reads here too.
    const fromServer = new Uint8Array(encodeBackup(state));
    const restored = await restoreFile(fromServer);
    expect(restored.slot).toBe(2);
    expect((await listSummaries()).map((row) => row.slot)).toEqual([1, 2]);
  });

  it("rejects a file that is not a backup", async () => {
    await expect(decodeBackupFile(new TextEncoder().encode("hello"))).rejects.toThrow(/not a Ten Percent backup/);
    await expect(restoreFile(new TextEncoder().encode("{}"))).rejects.toThrow(/not a Ten Percent backup/);
  });

  it("round trips a backup file in the browser's own gzip", async () => {
    const state = fresh();
    const bytes = await encodeBackupFile(state);
    expect(bytes[0]).toBe(0x1f);
    expect((await decodeBackupFile(bytes)).agency.name).toBe("Paper Lantern");
  });

  it("keeps small notes on the shelf", async () => {
    await metaSet("x", ["a"]);
    expect(await metaGet<string[]>("x")).toEqual(["a"]);
  });
});
