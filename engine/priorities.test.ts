import { describe, expect, it } from "vitest";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { clientPriority, priorityEffect } from "./priorities";
import { advanceWeeks } from "./turn";
import { absWeek } from "./schedule";

const catalog = fixtureCatalog();

describe("client priorities", () => {
  it("are fixed for a person and use all three kinds across a roster", () => {
    const seen = new Set<string>();
    for (let id = 1; id < 60; id++) {
      expect(clientPriority({ personId: id })).toBe(clientPriority({ personId: id }));
      seen.add(clientPriority({ personId: id }));
    }
    expect(seen.size).toBe(3);
  });

  it("give each kind of client a different, explained reaction to the same offer", () => {
    const state = createGame({ agencyName: "Xx", era: "today", seed: 5, catalog });
    const base = { fee: 1_000_000, walkAwayFee: 800_000, prestige: 80 } as never;
    const find = (kind: string) => {
      for (let id = 1; id < 60; id++) if (clientPriority({ personId: id }) === kind) return { personId: id, name: "Test", loyalty: 50 } as never;
      throw new Error("none");
    };
    const money = priorityEffect(state, find("income"), base, "accept");
    const serious = priorityEffect(state, find("prestige"), base, "decline");
    expect(money!.delta).toBe(2);
    expect(money!.cause).toMatch(/money/);
    expect(serious!.delta).toBe(-2);
    expect(serious!.cause).toMatch(/serious/);
    const cheap = { fee: 800_000, walkAwayFee: 800_000, prestige: 20 } as never;
    expect(priorityEffect(state, find("income"), cheap, "accept")!.delta).toBe(-2);
    expect(priorityEffect(state, find("prestige"), cheap, "accept")!.delta).toBe(-2);
  });
});

describe("event cooldown", () => {
  it("never repeats the same story for the same person within eight weeks", () => {
    for (const seed of [3, 4, 5]) {
      let state = createGame({ agencyName: "Xx", era: "today", seed, catalog });
      for (let week = 0; week < 104; week++) state = advanceWeeks(state, catalog, 1, { autoResolveEvents: true }).state;
      const events = [...state.events].sort((a, b) => absWeek(a.date) - absWeek(b.date));
      for (let i = 0; i < events.length; i++) {
        for (let j = i + 1; j < events.length; j++) {
          if (events[i]!.type === events[j]!.type && events[i]!.personId === events[j]!.personId) {
            expect(absWeek(events[j]!.date) - absWeek(events[i]!.date)).toBeGreaterThanOrEqual(8);
          }
        }
      }
    }
  }, 180_000);
});
