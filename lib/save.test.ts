import { describe, expect, it } from "vitest";
import { advanceWeeks } from "@/engine/turn";
import { createGame } from "@/engine/create";
import { fixtureCatalog } from "@/engine/fixture";
import type { GameState } from "@/engine/types";
import {
  applyRecord,
  joinState,
  planCommit,
  recordFromState,
  runTransaction,
  SaveConflictError,
  statesMatch,
  type SlotRecord,
} from "@/lib/save-diff";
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

  it("writes only the chunk that changed", () => {
    const state = fresh();
    const record = openRecord(state);
    const next = structuredClone(state);
    next.projects[0]!.title = "A Different Picture";
    const planned = planCommit(record, record.saveVersion, next, savedAt);
    expect(planned.upserts.filter((chunk) => chunk.kind === "projects")).toHaveLength(1);
    expect(planned.upserts.filter((chunk) => chunk.kind === "clients")).toHaveLength(0);
    expect(planned.deletes).toHaveLength(0);
    expect(planned.record.saveVersion).toBe(2);
  });

  it("rejects a stale version from another tab", () => {
    const state = fresh();
    const record = openRecord(state);
    const first = planCommit(record, 1, state, savedAt);
    applyRecord(record, first.record);
    expect(() => planCommit(record, 1, state, savedAt)).toThrow(SaveConflictError);
  });
});

describe("autosave", () => {
  it("writes a skip once and reloads equal state", async () => {
    const start = fresh(21);
    const record = openRecord(start);
    let writes = 0;
    const result = await advanceAndSave({
      state: start,
      version: record.saveVersion,
      weeks: 4,
      catalog,
      stopOnEvent: false,
      commit: async (version, state) => {
        const planned = planCommit(record, version, state, savedAt);
        applyRecord(record, planned.record);
        writes += 1;
        return { saveVersion: planned.record.saveVersion };
      },
    });
    expect(writes).toBe(1);
    expect(result.version).toBe(2);
    const loaded = joinState(record.head, record.chunks);
    const direct = advanceWeeks(fresh(21), catalog, 4, { autoResolveEvents: false });
    expect(statesMatch(loaded, direct.state)).toBe(true);
    expect(statesMatch(loaded, result.state)).toBe(true);
  });

  it("leaves the save as it was when the write fails", async () => {
    const start = fresh(5);
    const record = openRecord(start);
    await expect(advanceAndSave({
      state: start,
      version: 1,
      weeks: 3,
      catalog,
      commit: async () => {
        throw new Error("crash");
      },
    })).rejects.toThrow("crash");
    expect(record.saveVersion).toBe(1);
    const untouched = openRecord(fresh(5));
    expect(statesMatch(joinState(record.head, record.chunks), joinState(untouched.head, untouched.chunks))).toBe(true);
  });

  it("continues the rng identically after a load", () => {
    const start = fresh(9);
    const record = openRecord(start);
    let cursor = start;
    for (let week = 0; week < 3; week++) {
      const advanced = advanceWeeks(cursor, catalog, 1, { autoResolveEvents: false, continueRecap: week > 0 });
      const planned = planCommit(record, record.saveVersion, advanced.state, savedAt);
      applyRecord(record, planned.record);
      cursor = advanced.state;
    }
    const loaded = joinState(record.head, record.chunks);
    const afterLoad = advanceWeeks(loaded, catalog, 1, { autoResolveEvents: false, continueRecap: true });
    const continuous = advanceWeeks(fresh(9), catalog, 4, { autoResolveEvents: false });
    expect(afterLoad.state.date).toEqual(continuous.state.date);
    expect(afterLoad.state.rng).toEqual(continuous.state.rng);
    expect(afterLoad.state.seed).toBe(continuous.state.seed);
    expect(statesMatch(afterLoad.state, continuous.state)).toBe(true);
  });

  it("rolls a mid-turn write back to the previous week", () => {
    const start = fresh(3);
    const record = openRecord(start);
    const week1 = advanceWeeks(start, catalog, 1, { autoResolveEvents: false });
    applyRecord(record, planCommit(record, 1, week1.state, savedAt).record);
    const snapshot = structuredClone(record);
    expect(() => {
      runTransaction(record, () => {
        const week2 = advanceWeeks(week1.state, catalog, 1, { autoResolveEvents: false });
        applyRecord(record, planCommit(record, record.saveVersion, week2.state, savedAt).record);
        throw new Error("crash");
      });
    }).toThrow("crash");
    expect(record.saveVersion).toBe(snapshot.saveVersion);
    expect(statesMatch(joinState(record.head, record.chunks), week1.state)).toBe(true);
    expect(statesMatch(joinState(record.head, record.chunks), joinState(snapshot.head, snapshot.chunks))).toBe(true);
  });
});
