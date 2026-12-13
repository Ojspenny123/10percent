import type { GameState } from "@/engine/types";
import { migrateCareer } from "@/engine/career";
import { parseState } from "@/lib/parse-state";
import { rosterCount, SaveConflictError } from "@/lib/save-diff";
import { backupText, decodeBackupFile, gunzip, gzip } from "@/lib/local/file";
import { getAll, getOne, metaGet, metaSet, putOne, transact } from "@/lib/local/idb";
import type { BackupReason, BackupSummary, LoadedSlot, SlotSummary } from "@/lib/local/types";

/** A rolling backup is taken when the newest one for that slot is at least this old. */
export const BACKUP_EVERY_MS = 30 * 60_000;
export const BACKUPS_KEPT = 10;
/** Copies of deleted or replaced slots, across all slots. */
const REMOVED_KEPT = 10;
export const SLOT_KEY = "tenpercent_slot";

type SlotRow = SlotSummary & { name: string; version: number };
type BackupRow = BackupSummary;

export function newId(): string {
  const c = globalThis.crypto as Crypto | undefined;
  if (c?.randomUUID) return c.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`;
}

function describe(state: GameState) {
  return {
    name: state.agency.name,
    agencyName: state.agency.name,
    era: state.era,
    year: state.date.year,
    week: state.date.week,
    cash: Math.round(state.agency.cash),
    roster: rosterCount(state),
  };
}

function summaryOf(row: SlotRow): SlotSummary {
  return { id: row.id, slot: row.slot, agencyName: row.agencyName, era: row.era, year: row.year, week: row.week, cash: row.cash, roster: row.roster, savedAt: row.savedAt };
}

/* ---------- the active save, held in memory and shared with the screens ---------- */

type Listener = () => void;
const listeners = new Set<Listener>();
let active: LoadedSlot | null = null;
let revision = 0;

export function subscribe(listener: Listener): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}
export const getActive = (): LoadedSlot | null => active;
export const getRevision = (): number => revision;

function announce(): void {
  revision += 1;
  for (const listener of listeners) listener();
}

/** Tells every part of the app that saves or backups changed. */
export function changed(): void {
  announce();
}

function remember(id: string | null): void {
  try {
    if (id) localStorage.setItem(SLOT_KEY, id);
    else localStorage.removeItem(SLOT_KEY);
  } catch {
    // Storage blocked: the player picks a save each visit.
  }
}

function remembered(): string | null {
  try {
    return localStorage.getItem(SLOT_KEY);
  } catch {
    return null;
  }
}

export async function listSummaries(): Promise<SlotSummary[]> {
  const rows = await getAll<SlotRow>("slots");
  return rows.map(summaryOf).sort((a, b) => a.slot - b.slot);
}

async function readRaw(id: string): Promise<{ row: SlotRow; json: string } | null> {
  const [row, save] = await Promise.all([getOne<SlotRow>("slots", id), getOne<{ id: string; json: string }>("saves", id)]);
  if (!row || !save) return null;
  return { row, json: save.json };
}

export async function loadSlot(id: string): Promise<LoadedSlot | null> {
  const raw = await readRaw(id);
  if (!raw) return null;
  const state = parseState(JSON.parse(raw.json));
  migrateCareer(state);
  return { ...summaryOf(raw.row), name: raw.row.name, saveVersion: raw.row.version, state };
}

/** Opens the save the player last used, if it is still here. */
export async function initStore(): Promise<void> {
  const id = remembered();
  if (!id) return;
  try {
    const loaded = await loadSlot(id);
    if (loaded) {
      active = loaded;
      announce();
    } else {
      remember(null);
    }
  } catch (error) {
    console.error("[store] could not open the last save", error);
    throw error;
  }
}

export async function openSlot(id: string): Promise<LoadedSlot> {
  const loaded = await loadSlot(id);
  if (!loaded) throw new Error("That save is gone.");
  active = loaded;
  remember(id);
  announce();
  return loaded;
}

export function closeSlot(): void {
  active = null;
  remember(null);
  announce();
}

/** Another tab saved: take its version. */
export async function refreshActive(): Promise<void> {
  if (!active) return;
  const loaded = await loadSlot(active.id);
  if (!loaded) {
    active = null;
    announce();
    return;
  }
  if (loaded.saveVersion !== active.saveVersion) {
    active = loaded;
    announce();
  }
}

/* ---------- saving ---------- */

/**
 * Writes the next version of a save. Fails if another tab got there first, so two tabs never
 * overwrite each other. The first time in half an hour, the version being replaced is kept as a backup.
 */
export async function commitSlot(id: string, expectedVersion: number, state: GameState): Promise<{ saveVersion: number; savedAt: string }> {
  const json = JSON.stringify(state);
  const info = describe(state);
  const savedAt = new Date().toISOString();
  let before = null as { row: SlotRow; json: string } | null;
  await transact(["slots", "saves"], "readwrite", (tx, _done, fail) => {
    const slots = tx.objectStore("slots");
    const saves = tx.objectStore("saves");
    const found = slots.get(id);
    found.onsuccess = () => {
      try {
        const row = found.result as SlotRow | undefined;
        if (!row) return fail(new Error("That save is gone."));
        if (row.version !== expectedVersion) return fail(new SaveConflictError());
        const old = saves.get(id);
        old.onsuccess = () => {
          try {
            before = old.result ? { row, json: (old.result as { json: string }).json } : null;
            slots.put({ ...row, ...info, savedAt, version: expectedVersion + 1 } satisfies SlotRow);
            saves.put({ id, json });
          } catch (error) {
            fail(error);
          }
        };
      } catch (error) {
        fail(error);
      }
    };
  });
  if (before) queueBackup(before);
  if (active?.id === id) {
    active = { ...active, ...info, savedAt, saveVersion: expectedVersion + 1, state };
    announce();
  }
  broadcast({ id, version: expectedVersion + 1 });
  return { saveVersion: expectedVersion + 1, savedAt };
}

let backupQueue: Promise<void> = Promise.resolve();

/** One at a time, so two quick saves cannot both decide a backup is due. */
function queueBackup(before: { row: SlotRow; json: string }): void {
  backupQueue = backupQueue.then(() => rollingBackup(before));
}

/** Resolves when every backup started so far has been written. */
export function backupsSettled(): Promise<void> {
  return backupQueue;
}

async function rollingBackup(before: { row: SlotRow; json: string }): Promise<void> {
  try {
    const rows = (await getAll<BackupRow>("backups")).filter((row) => row.slotId === before.row.id && row.reason === "auto");
    rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (rows[0] && Date.now() - Date.parse(rows[0].createdAt) < BACKUP_EVERY_MS) return;
    await keepBackup(before.row, before.json, "auto");
    const stale = rows.slice(BACKUPS_KEPT - 1);
    if (stale.length) await dropBackups(stale.map((row) => row.id));
    announce();
  } catch (error) {
    // A backup that fails must never fail the save that triggered it.
    console.error("[store] rolling backup failed", error);
  }
}

async function keepBackup(row: SlotRow, json: string, reason: BackupReason): Promise<void> {
  const data = await gzip(backupText(json));
  const id = newId();
  const summary: BackupRow = {
    id,
    slotId: row.id,
    slot: row.slot,
    reason,
    agencyName: row.agencyName,
    year: row.year,
    week: row.week,
    cash: row.cash,
    roster: row.roster,
    createdAt: new Date().toISOString(),
  };
  await transact(["backups", "backupData"], "readwrite", (tx) => {
    tx.objectStore("backups").put(summary);
    tx.objectStore("backupData").put({ id, data });
  });
}

async function dropBackups(ids: string[]): Promise<void> {
  if (!ids.length) return;
  await transact(["backups", "backupData"], "readwrite", (tx) => {
    for (const id of ids) {
      tx.objectStore("backups").delete(id);
      tx.objectStore("backupData").delete(id);
    }
  });
}

async function trimRemoved(): Promise<void> {
  const rows = (await getAll<BackupRow>("backups")).filter((row) => row.reason !== "auto");
  rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  await dropBackups(rows.slice(REMOVED_KEPT).map((row) => row.id));
}

export async function listBackups(): Promise<BackupSummary[]> {
  const rows = await getAll<BackupRow>("backups");
  return rows.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export async function readBackup(id: string): Promise<{ agencyName: string; year: number; week: number; data: Uint8Array } | null> {
  const [row, data] = await Promise.all([getOne<BackupRow>("backups", id), getOne<{ id: string; data: Uint8Array }>("backupData", id)]);
  if (!row || !data) return null;
  return { agencyName: row.agencyName, year: row.year, week: row.week, data: data.data };
}

export function firstFreeSlot(used: Iterable<number>): number | undefined {
  const taken = new Set(used);
  return [1, 2, 3, 4, 5].find((slot) => !taken.has(slot));
}

/** A new save in the given slot. Whatever was in that slot is kept as a backup first. */
export async function writeNewGame(slotNumber: number, state: GameState, reason: BackupReason = "replaced"): Promise<{ id: string; saveVersion: number }> {
  const rows = await getAll<SlotRow>("slots");
  const old = rows.find((row) => row.slot === slotNumber);
  if (old) {
    const raw = await readRaw(old.id);
    if (raw) await keepBackup(old, raw.json, reason);
  }
  const id = newId();
  const json = JSON.stringify(state);
  const row: SlotRow = { id, slot: slotNumber, savedAt: new Date().toISOString(), version: 1, ...describe(state) };
  await transact(["slots", "saves"], "readwrite", (tx) => {
    if (old) {
      tx.objectStore("slots").delete(old.id);
      tx.objectStore("saves").delete(old.id);
    }
    tx.objectStore("slots").put(row);
    tx.objectStore("saves").put({ id, json });
  });
  await trimRemoved();
  if (active && old && active.id === old.id) closeSlot();
  announce();
  return { id, saveVersion: 1 };
}

/** The same career in the next free slot. */
export async function copySlot(sourceId: string, expectedVersion: number): Promise<{ id: string; slot: number }> {
  const rows = await getAll<SlotRow>("slots");
  const source = rows.find((row) => row.id === sourceId);
  if (!source) throw new Error("That save is gone.");
  if (source.version !== expectedVersion) throw new SaveConflictError();
  const slot = firstFreeSlot(rows.map((row) => row.slot));
  if (!slot) throw new Error("All five slots are full. Delete one from the Game menu first.");
  const raw = await readRaw(sourceId);
  if (!raw) throw new Error("That save is gone.");
  const id = newId();
  const row: SlotRow = { ...source, id, slot, version: 1, savedAt: new Date().toISOString() };
  await transact(["slots", "saves"], "readwrite", (tx) => {
    tx.objectStore("slots").put(row);
    tx.objectStore("saves").put({ id, json: raw.json });
  });
  announce();
  return { id, slot };
}

/** The slot goes, with a copy kept in the backups. */
export async function deleteSlot(id: string): Promise<void> {
  const raw = await readRaw(id);
  if (!raw) return;
  await keepBackup(raw.row, raw.json, "deleted");
  await transact(["slots", "saves"], "readwrite", (tx) => {
    tx.objectStore("slots").delete(id);
    tx.objectStore("saves").delete(id);
  });
  await trimRemoved();
  if (active?.id === id) closeSlot();
  announce();
}

/** A save as a backup file the player can keep. */
export async function exportSlot(id: string): Promise<{ agencyName: string; year: number; week: number; data: Uint8Array } | null> {
  const raw = await readRaw(id);
  if (!raw) return null;
  return { agencyName: raw.row.agencyName, year: raw.row.year, week: raw.row.week, data: await gzip(backupText(raw.json)) };
}

/** Puts a backup file's career into a free slot. Existing saves are never written over. */
export async function restoreFile(bytes: Uint8Array): Promise<{ id: string; slot: number }> {
  const state = await decodeBackupFile(bytes);
  const used = (await listSummaries()).map((row) => row.slot);
  const slot = firstFreeSlot(used);
  if (!slot) throw new Error("All five slots are full. Delete one from the Game menu first.");
  const saved = await writeNewGame(slot, state);
  return { id: saved.id, slot };
}

export { gunzip, metaGet, metaSet, putOne };

/* ---------- other tabs ---------- */

type Ping = { id: string; version: number };
let channel: BroadcastChannel | null = null;

function broadcast(ping: Ping): void {
  try {
    channel ??= new BroadcastChannel("ten-percent");
    channel.postMessage(ping);
  } catch {
    // No BroadcastChannel: the version check at save time still protects the save.
  }
}

export function watchOtherTabs(): () => void {
  try {
    channel ??= new BroadcastChannel("ten-percent");
  } catch {
    return () => {};
  }
  const target = channel;
  const onMessage = (event: MessageEvent<Ping>) => {
    if (active && event.data?.id === active.id && event.data.version > active.saveVersion) void refreshActive();
    else announce();
  };
  target.addEventListener("message", onMessage);
  return () => target.removeEventListener("message", onMessage);
}
