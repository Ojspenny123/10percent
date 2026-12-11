import { describe, expect, it } from "vitest";
import { advanceWeeks } from "@/engine/turn";
import { createGame } from "@/engine/create";
import { fixtureCatalog } from "@/engine/fixture";
import type { GameState } from "@/engine/types";
import {
  joinState,
  recordFromState,
  statesMatch,
  type SlotRecord,
} from "@/lib/save-diff";
import { decodeBackup, encodeBackup } from "@/lib/backup";
import { advanceAndSave } from "@/lib/save-weeks";

const catalog = fixtureCatalog();
const savedAt = "2026-10-02T12:00:00.000Z";

function fresh(seed = 7): GameState {
  return createGame({ agencyName: "Paper Lantern", era: "today", seed, catalog });
}

function openRecord(state: GameState, id = "slot-a"): SlotRecord {
  return recordFromState(id, 1, state, savedAt);
}

describe("save deltas", () => {
  it("keeps both inbox notes when a legacy save reused an id", () => {
    const state = fresh();
    const extra = { ...state.inbox[0]!, id: state.inbox[0]!.id, title: "Second note", body: "Kept" };
    state.inbox.push(extra);
    const record = openRecord(state);
    const loaded = joinState(structuredClone(record.head), structuredClone(record.chunks));
    expect(loaded.inbox.filter((item) => item.id === extra.id)).toHaveLength(2);
    expect(loaded.inbox.some((item) => item.title === "Second note")).toBe(true);
    expect(record.chunks.filter((chunk) => chunk.kind === "inbox")).toHaveLength(state.inbox.length);
  });

  it("reloads a split save as the same state", () => {
    const state = fresh();
    const record = openRecord(state);
    expect(statesMatch(joinState(record.head, record.chunks), state)).toBe(true);
    expect(record.head.seed).toBe(state.seed);
    expect(record.head.rng).toEqual(state.rng);
  });
});

describe("autosave", () => {
  it("writes a skip once and reloads equal state", async () => {
    const start = fresh(21);
    let stored = encodeBackup(start);
    let writes = 0;
    const result = await advanceAndSave({
      state: start,
      version: 1,
      weeks: 4,
      catalog,
      stopOnEvent: false,
      commit: async (version, state) => {
        stored = encodeBackup(state);
        writes += 1;
        return { saveVersion: version + 1 };
      },
    });
    expect(writes).toBe(1);
    expect(result.version).toBe(2);
    const direct = advanceWeeks(fresh(21), catalog, 4, { autoResolveEvents: false });
    expect(statesMatch(decodeBackup(stored), direct.state)).toBe(true);
    expect(statesMatch(decodeBackup(stored), result.state)).toBe(true);
  });

  it("passes a failed write on to the caller", async () => {
    await expect(advanceAndSave({
      state: fresh(5),
      version: 1,
      weeks: 3,
      catalog,
      commit: async () => {
        throw new Error("crash");
      },
    })).rejects.toThrow("crash");
  });

  it("continues the rng identically after a load", () => {
    let cursor = fresh(9);
    for (let week = 0; week < 3; week++) {
      cursor = advanceWeeks(cursor, catalog, 1, { autoResolveEvents: false, continueRecap: week > 0 }).state;
    }
    const loaded = decodeBackup(encodeBackup(cursor));
    const afterLoad = advanceWeeks(loaded, catalog, 1, { autoResolveEvents: false, continueRecap: true });
    const continuous = advanceWeeks(fresh(9), catalog, 4, { autoResolveEvents: false });
    expect(afterLoad.state.date).toEqual(continuous.state.date);
    expect(afterLoad.state.rng).toEqual(continuous.state.rng);
    expect(afterLoad.state.seed).toBe(continuous.state.seed);
    expect(statesMatch(afterLoad.state, continuous.state)).toBe(true);
  });
});
