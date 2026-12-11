import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGame } from "@/engine/create";
import { fixtureCatalog } from "@/engine/fixture";
import { decodeBackup } from "@/lib/backup";
import { parseState } from "@/lib/parse-state";
import { splitState, stableStringify } from "@/lib/save-diff";

type Row = Record<string, unknown>;

/** A stand-in for the save tables: enough of Prisma to run the real save code. */
const db = vi.hoisted(() => ({ slots: [] as unknown[], chunks: [] as unknown[], backups: [] as unknown[], seq: 0, damage: false }));

vi.mock("@/lib/prisma", () => {
  const table = (name: "slots" | "chunks" | "backups") => db[name] as Row[];
  const matches = (row: Row, where: Row = {}): boolean =>
    Object.entries(where).every(([key, wanted]) => {
      if (wanted && typeof wanted === "object" && "in" in wanted) return (wanted as { in: unknown[] }).in.includes(row[key]);
      return row[key] === wanted;
    });
  const pick = (row: Row, select?: Row) => (select ? Object.fromEntries(Object.keys(select).map((key) => [key, row[key] ?? null])) : { ...row });
  const sorted = (rows: Row[], orderBy?: Row) => {
    if (!orderBy) return rows;
    const [key, direction] = Object.entries(orderBy)[0]!;
    return [...rows].sort((a, b) => (Number(a[key]) - Number(b[key])) * (direction === "desc" ? -1 : 1));
  };
  const model = (name: "slots" | "chunks" | "backups") => ({
    findUnique: async ({ where, select, include }: { where: Row; select?: Row; include?: Row }) => {
      const row = table(name).find((item) => matches(item, where));
      if (!row) return null;
      const found = pick(row, select);
      if (include) found.chunks = table("chunks").filter((chunk) => chunk.slotId === row.id);
      if (db.damage && select && Object.keys(select).join() === "packed") found.packed = (await import("node:zlib")).gzipSync('{"game":"ten-percent","state":{}}');
      return found;
    },
    findFirst: async ({ where, orderBy, select }: { where: Row; orderBy?: Row; select?: Row }) => {
      const row = sorted(table(name).filter((item) => matches(item, where)), orderBy)[0];
      return row ? pick(row, select) : null;
    },
    findMany: async ({ where, orderBy, skip = 0, select }: { where?: Row; orderBy?: Row; skip?: number; select?: Row } = {}) =>
      sorted(table(name).filter((item) => matches(item, where)), orderBy).slice(skip).map((row) => pick(row, select)),
    create: async ({ data }: { data: Row }) => {
      db.seq += 1;
      const row = { id: `${name}_${db.seq}`, createdAt: new Date(Date.UTC(2026, 0, 1) + db.seq), ...data };
      table(name).push(row);
      return { ...row };
    },
    update: async ({ where, data }: { where: Row; data: Row }) => Object.assign(table(name).find((item) => matches(item, where))!, data),
    updateMany: async ({ where, data }: { where: Row; data: Row }) => {
      const rows = table(name).filter((item) => matches(item, where));
      rows.forEach((row) => Object.assign(row, data));
      return { count: rows.length };
    },
    delete: async ({ where }: { where: Row }) => {
      db[name] = table(name).filter((item) => !matches(item, where));
    },
    deleteMany: async ({ where }: { where: Row }) => {
      db[name] = table(name).filter((item) => !matches(item, where));
    },
  });
  const prisma = {
    saveSlot: model("slots"),
    saveChunk: model("chunks"),
    saveBackup: model("backups"),
    $transaction: async <T>(run: (tx: unknown) => Promise<T>) => {
      const before = { slots: table("slots").map((row) => ({ ...row })), chunks: [...table("chunks")], backups: [...table("backups")] };
      try {
        return await run(prisma);
      } catch (error) {
        Object.assign(db, before);
        throw error;
      }
    },
  };
  return { prisma };
});

const { BACKUP_EVERY_MS, BACKUPS_KEPT, commitSlot, copySlot, deleteSlot, listBackups, loadSlot, readBackup, writeNewGame } = await import("@/lib/persist");

function newGame(seed = 5) {
  return createGame({ agencyName: "Save House", era: "today", seed, catalog: fixtureCatalog() });
}

/** A save as the previous release stored it: a head row plus one row per item. */
function oldLayout() {
  const state = newGame();
  state.agency.cash = 4242;
  const { head, chunks } = splitState(state);
  db.slots = [{ id: "old", slot: 1, name: "Save House", agencyName: "Save House", era: "today", year: 2026, week: 1, cash: 4242, roster: 0, saveVersion: 7, savedAt: new Date(), state: {}, head, packed: null }];
  db.chunks = chunks.map((chunk) => ({ slotId: "old", ...chunk }));
  return parseState(structuredClone(state));
}

const same = (a: unknown, b: unknown) => stableStringify(JSON.parse(JSON.stringify(a))) === stableStringify(JSON.parse(JSON.stringify(b)));

describe("saving", () => {
  beforeEach(() => Object.assign(db, { slots: [], chunks: [], backups: [], seq: 0, damage: false }));

  it("converts an old save without losing anything and keeps the old rows", async () => {
    const original = oldLayout();
    const rows = db.chunks.length;
    const loaded = (await loadSlot("old"))!;
    expect(same(loaded.state, original)).toBe(true);
    expect(loaded.saveVersion).toBe(8);
    expect(db.chunks).toHaveLength(rows);
    expect((db.slots[0] as Row).head).toHaveProperty("retired.order");
    const [backup] = await listBackups();
    expect(backup).toMatchObject({ reason: "update", cash: 4242 });
    expect(same(decodeBackup((await readBackup(backup!.id))!.data), original)).toBe(true);
    await loadSlot("old");
    expect(db.backups).toHaveLength(1);
  });

  it("leaves the old save alone if the converted copy does not match", async () => {
    oldLayout();
    db.damage = true;
    await expect(loadSlot("old")).rejects.toThrow("did not match");
    const row = db.slots[0] as Row;
    expect(row.packed).toBeNull();
    expect(row.saveVersion).toBe(7);
    expect(row.head).toHaveProperty("order");
    expect(db.backups).toHaveLength(0);
  });

  it("saves and reads back, and refuses an out-of-date copy", async () => {
    const { id } = await writeNewGame(1, newGame());
    const first = (await loadSlot(id))!.state;
    const second = structuredClone(first);
    first.agency.cash = 111;
    await commitSlot(id, 1, first);
    second.agency.cash = 999;
    await expect(commitSlot(id, 1, second)).rejects.toThrow("another tab");
    const loaded = (await loadSlot(id))!;
    expect(loaded.saveVersion).toBe(2);
    expect(same(loaded.state, first)).toBe(true);
    expect(loaded.cash).toBe(111);
  });

  it("takes a rolling backup at most every half hour and keeps the last ten", async () => {
    const { id } = await writeNewGame(1, newGame());
    const state = (await loadSlot(id))!.state;
    const start = Date.UTC(2026, 0, 1);
    // The stand-in stamps backups just after `start`, so saves are timed from there.
    state.agency.cash = 1;
    await commitSlot(id, 1, state, new Date(start));
    state.agency.cash = 2;
    await commitSlot(id, 2, state, new Date(start + 60_000));
    expect(db.backups).toHaveLength(1);
    expect((db.backups[0] as Row).cash).not.toBe(1);
    for (let n = 0; n < 15; n++) await commitSlot(id, 3 + n, state, new Date(start + (n + 2) * BACKUP_EVERY_MS));
    expect(db.backups).toHaveLength(BACKUPS_KEPT);
  });

  it("keeps a copy of a deleted or replaced slot", async () => {
    const { id } = await writeNewGame(1, newGame());
    await copySlot(id, 1);
    await writeNewGame(1, newGame(8));
    await deleteSlot(id);
    expect((await listBackups()).map((item) => item.reason).sort()).toEqual(["deleted", "replaced"]);
    expect(db.slots).toHaveLength(1);
  });
});
