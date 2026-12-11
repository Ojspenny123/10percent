import { gunzipSync } from "node:zlib";
import { Prisma } from "@prisma/client";
import type { GameState } from "@/engine/types";
import { decodeBackup, encodeBackup } from "@/lib/backup";
import { retryRead } from "@/lib/db-retry";
import { parseState } from "@/lib/parse-state";
import { prisma } from "@/lib/prisma";
import { joinState, rosterCount, SaveConflictError, stableStringify, type Chunk, type ListKey, type SaveHead } from "@/lib/save-diff";

/** A database that is waking needs more than the default 2 seconds to start a transaction. */
const TX = { maxWait: 10_000, timeout: 20_000 };

/** A rolling backup is taken when the newest one is at least this old. */
export const BACKUP_EVERY_MS = 30 * 60_000;
export const BACKUPS_KEPT = 10;
/** Copies of deleted or overwritten slots, across all slots. */
const REMOVED_KEPT = 10;

/** "update" is the career as it was before the storage change and is never cleared out. */
export type BackupReason = "update" | "auto" | "deleted" | "replaced";

const SUMMARY = { id: true, slot: true, agencyName: true, era: true, year: true, week: true, cash: true, roster: true, savedAt: true } as const;
const CURRENT = { ...SUMMARY, name: true, saveVersion: true, packed: true } as const;

export type SlotSummary = {
  id: string;
  slot: number;
  agencyName: string;
  era: string;
  year: number;
  week: number;
  cash: number;
  roster: number;
  savedAt: string;
};

export type LoadedSlot = SlotSummary & { name: string; saveVersion: number; state: GameState };

export type BackupSummary = {
  id: string;
  slot: number;
  reason: BackupReason;
  agencyName: string;
  year: number;
  week: number;
  cash: number;
  roster: number;
  createdAt: string;
};

type Tx = Prisma.TransactionClient;
type Packed = Uint8Array<ArrayBuffer>;

function pack(state: GameState): Packed {
  return new Uint8Array(encodeBackup(state));
}

function unpack(data: Uint8Array): GameState {
  return decodeBackup(Buffer.from(data));
}

function summaryOf(state: GameState) {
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

type Described = { id: string; slot: number; agencyName: string; year: number; week: number; cash: number; roster: number };

async function keepBackup(tx: Tx, row: Described, data: Uint8Array, reason: BackupReason): Promise<void> {
  await tx.saveBackup.create({
    data: {
      slotId: row.id,
      slot: row.slot,
      reason,
      agencyName: row.agencyName,
      year: row.year,
      week: row.week,
      cash: row.cash,
      roster: row.roster,
      data: new Uint8Array(data),
    },
  });
}

async function trim(tx: Tx, where: Prisma.SaveBackupWhereInput, keep: number): Promise<void> {
  const old = await tx.saveBackup.findMany({ where, orderBy: { createdAt: "desc" }, skip: keep, select: { id: true } });
  if (old.length) await tx.saveBackup.deleteMany({ where: { id: { in: old.map((item) => item.id) } } });
}

function isChunked(head: unknown): head is SaveHead {
  return Boolean(head && typeof head === "object" && !Array.isArray(head) && "order" in head && "rng" in head && "agency" in head);
}

/**
 * Moves a save from the old layout into one compressed value. The old rows are left where they are,
 * and the new value is read back and compared before anything is committed.
 */
async function convert(id: string): Promise<void> {
  const row = await retryRead(() => prisma.saveSlot.findUnique({ where: { id }, include: { chunks: true } }));
  if (!row || row.packed) return;
  let state: GameState;
  if (isChunked(row.head)) {
    const chunks: Chunk[] = row.chunks.map((chunk) => ({ kind: chunk.kind as ListKey, entityId: chunk.entityId, payload: chunk.payload }));
    state = joinState(row.head, chunks);
  } else {
    const legacy = row.state;
    if (!legacy || typeof legacy !== "object" || Array.isArray(legacy) || !("agency" in legacy)) throw new Error("This save could not be read.");
    state = parseState(structuredClone(legacy));
  }
  const data = pack(state);
  const expected = stableStringify(JSON.parse(JSON.stringify(state)));
  await prisma.$transaction(async (tx) => {
    // The version moves on so that a page still running the previous release cannot write over this.
    // Wrapping the old head does the same: that release no longer sees a save it can open.
    const claimed = await tx.saveSlot.updateMany({
      where: { id, saveVersion: row.saveVersion },
      data: {
        packed: data,
        saveVersion: row.saveVersion + 1,
        head: { retired: row.head ?? null } as unknown as Prisma.InputJsonValue,
      },
    });
    if (claimed.count !== 1) throw new SaveConflictError("This save was updated. Reload before you continue.");
    const stored = await tx.saveSlot.findUnique({ where: { id }, select: { packed: true } });
    if (!stored?.packed || stableStringify(JSON.parse(JSON.stringify(unpackRaw(stored.packed)))) !== expected) {
      throw new Error("The converted save did not match the original, so the original was kept.");
    }
    await keepBackup(tx, row, data, "update");
  }, TX);
}

/** The state exactly as written, before any migration touches it. */
function unpackRaw(data: Uint8Array): unknown {
  return (JSON.parse(gunzipSync(Buffer.from(data)).toString("utf8")) as { state: unknown }).state;
}

export async function loadSlot(id: string): Promise<LoadedSlot | null> {
  const read = () => retryRead(() => prisma.saveSlot.findUnique({ where: { id }, select: CURRENT }));
  let row = await read();
  if (!row) return null;
  if (!row.packed) {
    try {
      await convert(id);
    } catch (error) {
      // Another request may have converted it first.
      if (!(await read())?.packed) throw error;
    }
    row = await read();
    if (!row) return null;
    if (!row.packed) throw new Error("This save could not be read.");
  }
  const { packed, savedAt, ...rest } = row;
  return { ...rest, savedAt: savedAt.toISOString(), state: unpack(packed!) };
}

/** What the slot lists show. Reads the summary columns only, never the careers themselves. */
export async function listSummaries(): Promise<SlotSummary[]> {
  const rows = await retryRead(() => prisma.saveSlot.findMany({ select: SUMMARY, orderBy: { slot: "asc" } }));
  return rows.map((row) => ({ ...row, savedAt: row.savedAt.toISOString() }));
}

export async function slotExists(id: string): Promise<boolean> {
  return Boolean(await retryRead(() => prisma.saveSlot.findUnique({ where: { id }, select: { id: true } })));
}

export async function commitSlot(id: string, expectedVersion: number, state: GameState, savedAt = new Date()): Promise<{ saveVersion: number; savedAt: string }> {
  // Compressed before the transaction opens, so the database is held for as short a time as possible.
  const data = pack(state);
  return prisma.$transaction(async (tx) => {
    const latest = await tx.saveBackup.findFirst({ where: { slotId: id, reason: "auto" }, orderBy: { createdAt: "desc" }, select: { createdAt: true } });
    const due = !latest || savedAt.getTime() - latest.createdAt.getTime() >= BACKUP_EVERY_MS;
    const previous = due ? await tx.saveSlot.findUnique({ where: { id }, select: CURRENT }) : null;
    // Claim the version: a second writer waits on this row and then gets a clean conflict.
    const claimed = await tx.saveSlot.updateMany({
      where: { id, saveVersion: expectedVersion },
      data: { ...summaryOf(state), packed: data, saveVersion: expectedVersion + 1, savedAt },
    });
    if (claimed.count !== 1) throw new SaveConflictError();
    if (previous?.packed) {
      await keepBackup(tx, previous, previous.packed, "auto");
      await trim(tx, { slotId: id, reason: "auto" }, BACKUPS_KEPT);
    }
    return { saveVersion: expectedVersion + 1, savedAt: savedAt.toISOString() };
  }, TX);
}

/** Copies a slot that is about to be deleted or overwritten. A save that cannot be read is let go. */
async function keepRemoved(id: string, reason: "deleted" | "replaced"): Promise<void> {
  try {
    await convert(id);
  } catch (error) {
    // Only a damaged save is skipped. A database fault stops here, so nothing goes without a copy.
    if (!(error instanceof Error && /could not be read|missing its agency/.test(error.message))) throw error;
    console.error(`Slot ${id} was ${reason} without a copy: it could not be read.`, error);
  }
  await prisma.$transaction(async (tx) => {
    const row = await tx.saveSlot.findUnique({ where: { id }, select: CURRENT });
    if (!row?.packed) return;
    await keepBackup(tx, row, row.packed, reason);
    await trim(tx, { reason: { in: ["deleted", "replaced"] } }, REMOVED_KEPT);
  }, TX);
}

export async function writeNewGame(slotNumber: number, state: GameState): Promise<{ id: string; saveVersion: number }> {
  const taken = await prisma.saveSlot.findUnique({ where: { slot: slotNumber }, select: { id: true } });
  if (taken) await keepRemoved(taken.id, "replaced");
  const data = {
    ...summaryOf(state),
    saveVersion: 1,
    savedAt: new Date(),
    state: {} as Prisma.InputJsonValue,
    head: {} as Prisma.InputJsonValue,
    packed: pack(state),
  };
  return prisma.$transaction(async (tx) => {
    const existing = await tx.saveSlot.findUnique({ where: { slot: slotNumber }, select: { id: true } });
    const row = existing
      ? await tx.saveSlot.update({ where: { id: existing.id }, data, select: { id: true } })
      : await tx.saveSlot.create({ data: { slot: slotNumber, ...data }, select: { id: true } });
    if (existing) await tx.saveChunk.deleteMany({ where: { slotId: row.id } });
    return { id: row.id, saveVersion: 1 };
  }, TX);
}

export async function copySlot(sourceId: string, expectedVersion: number): Promise<{ id: string; slot: number }> {
  return prisma.$transaction(async (tx) => {
    const source = await tx.saveSlot.findUnique({ where: { id: sourceId }, select: CURRENT });
    if (!source?.packed) throw new Error("That save is gone.");
    if (source.saveVersion !== expectedVersion) throw new SaveConflictError();
    const used = await tx.saveSlot.findMany({ select: { slot: true } });
    const open = [1, 2, 3, 4, 5].find((slot) => !used.some((row) => row.slot === slot));
    if (!open) throw new Error("All five slots are full. Delete one from the Game menu first.");
    const created = await tx.saveSlot.create({
      data: {
        slot: open,
        name: source.name,
        agencyName: source.agencyName,
        era: source.era,
        year: source.year,
        week: source.week,
        cash: source.cash,
        roster: source.roster,
        saveVersion: 1,
        savedAt: new Date(),
        state: {} as Prisma.InputJsonValue,
        head: {} as Prisma.InputJsonValue,
        packed: new Uint8Array(source.packed),
      },
      select: { id: true },
    });
    return { id: created.id, slot: open };
  }, TX);
}

export async function deleteSlot(id: string): Promise<void> {
  await keepRemoved(id, "deleted");
  await prisma.saveSlot.delete({ where: { id } });
}

export async function listBackups(): Promise<BackupSummary[]> {
  const rows = await retryRead(() => prisma.saveBackup.findMany({
    select: { id: true, slot: true, reason: true, agencyName: true, year: true, week: true, cash: true, roster: true, createdAt: true },
    orderBy: { createdAt: "desc" },
  }));
  return rows.map((row) => ({ ...row, reason: row.reason as BackupReason, createdAt: row.createdAt.toISOString() }));
}

/** The backup as a file: the same bytes the Download button gives for a slot. */
export async function readBackup(id: string): Promise<{ agencyName: string; year: number; week: number; data: Buffer } | null> {
  const row = await retryRead(() => prisma.saveBackup.findUnique({ where: { id }, select: { agencyName: true, year: true, week: true, data: true } }));
  return row ? { ...row, data: Buffer.from(row.data) } : null;
}
