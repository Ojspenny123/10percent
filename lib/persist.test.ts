import { beforeEach, describe, expect, it, vi } from "vitest";
import { createGame } from "@/engine/create";
import { fixtureCatalog } from "@/engine/fixture";
import { stableStringify } from "@/lib/save-diff";

type Row = Record<string, unknown> & { id: string; slot: number; saveVersion: number };
type ChunkRow = { slotId: string; kind: string; entityId: string; payload: unknown; saveVersion: number };

/** A stand-in for the two save tables: enough of Prisma to run the real save code. */
const db = vi.hoisted(() => ({ slots: [] as unknown[], chunks: [] as unknown[], writes: 0 }));

vi.mock("@/lib/prisma", () => {
  const slots = () => db.slots as Row[];
  const chunks = () => db.chunks as ChunkRow[];
  const key = (row: ChunkRow) => `${row.slotId}|${row.kind}|${row.entityId}`;
  const copy = <T>(value: T): T => (value === undefined ? value : (JSON.parse(JSON.stringify(value)) as T));
  const find = (where: Partial<Row>) => slots().find((row) => (where.id ? row.id === where.id : row.slot === where.slot));
  const revive = (row: Row) => ({ ...copy(row), savedAt: new Date(row.savedAt as string), updatedAt: new Date(row.savedAt as string) });
  const prisma = {
    saveSlot: {
      findUnique: async ({ where }: { where: Partial<Row> }) => {
        const row = find(where);
        return row ? { ...revive(row), chunks: copy(chunks().filter((chunk) => chunk.slotId === row.id)) } : null;
      },
      create: async ({ data }: { data: Row }) => {
        const row = { ...copy(data), id: `slot_${data.slot}` };
        slots().push(row);
        return revive(row);
      },
      updateMany: async ({ where, data }: { where: { id: string; saveVersion: number }; data: Partial<Row> }) => {
        const row = slots().find((item) => item.id === where.id && item.saveVersion === where.saveVersion);
        if (row) Object.assign(row, copy(data));
        return { count: row ? 1 : 0 };
      },
    },
    saveChunk: {
      createMany: async ({ data }: { data: ChunkRow[] }) => {
        db.writes += 1;
        const taken = new Set(chunks().map(key));
        for (const row of data) {
          if (taken.has(key(row))) throw new Error(`duplicate chunk ${key(row)}`);
          chunks().push(copy(row));
        }
      },
      deleteMany: async ({ where }: { where: { slotId: string; OR?: { kind: string; entityId: string }[] } }) => {
        db.writes += 1;
        const drop = where.OR ? new Set(where.OR.map((item) => `${where.slotId}|${item.kind}|${item.entityId}`)) : null;
        db.chunks = chunks().filter((row) => (drop ? !drop.has(key(row)) : row.slotId !== where.slotId));
      },
    },
    $transaction: async <T>(run: (tx: unknown) => Promise<T>) => {
      const before = copy({ slots: db.slots, chunks: db.chunks });
      try {
        return await run(prisma);
      } catch (error) {
        db.slots = before.slots;
        db.chunks = before.chunks;
        throw error;
      }
    },
  };
  return { prisma };
});

const { commitSlot, loadSlot, writeNewGame } = await import("@/lib/persist");

function newGame() {
  return createGame({ agencyName: "Save House", era: "today", seed: 5, catalog: fixtureCatalog() });
}

describe("saving", () => {
  beforeEach(() => {
    db.slots = [];
    db.chunks = [];
    db.writes = 0;
  });

  it("writes changed, new and removed items in two statements and reads them back", async () => {
    const { id } = await writeNewGame(1, newGame());
    const state = (await loadSlot(id))!.state;
    state.news = [{ id: "n1", date: state.date, headline: "First", body: "" }, { id: "n2", date: state.date, headline: "Second", body: "" }];
    await commitSlot(id, 1, state);
    db.writes = 0;
    state.news = [{ ...state.news[1]!, headline: "Changed" }, { id: "n3", date: state.date, headline: "Third", body: "" }];
    state.agency.cash += 1234;
    await commitSlot(id, 2, state);
    expect(db.writes).toBe(2);
    const loaded = (await loadSlot(id))!;
    expect(loaded.saveVersion).toBe(3);
    expect(stableStringify(loaded.state.news)).toBe(stableStringify(state.news));
    expect(loaded.state.agency.cash).toBe(state.agency.cash);
  });

  it("refuses a save from an out-of-date copy and leaves the newer one alone", async () => {
    const { id } = await writeNewGame(1, newGame());
    const first = (await loadSlot(id))!.state;
    const second = structuredClone(first);
    first.agency.cash = 111;
    await commitSlot(id, 1, first);
    second.agency.cash = 999;
    await expect(commitSlot(id, 1, second)).rejects.toThrow("another tab");
    expect((await loadSlot(id))!.state.agency.cash).toBe(111);
  });
});
