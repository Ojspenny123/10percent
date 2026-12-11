import { describe, expect, it } from "vitest";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { addWeeks, busyPeople, scheduleConflict } from "./schedule";
import { advanceWeeks } from "./turn";

describe("busyPeople", () => {
  it("agrees with the one-person check for everyone, including holds and directors", () => {
    const catalog = fixtureCatalog();
    const state = advanceWeeks(createGame({ agencyName: "Busy", era: "today", seed: 11, catalog }), catalog, 60, { autoResolveEvents: true }).state;
    const everyone = [...catalog.actors, ...catalog.directors].map((person) => person.id);
    state.holds.push({ ...(state.holds[0] ?? { id: "h", kind: "hold", reason: "Test" }), id: "busy-test", personId: everyone[0]!, start: state.date, end: addWeeks(state.date, 3), kind: "hold" } as unknown as (typeof state.holds)[number]);
    const film = state.projects.find((project) => !project.cancelled)!;
    film.clientDirector = { ...(film.clientDirector ?? {}), personId: everyone[1]! } as typeof film.clientDirector;
    let booked = 0;
    for (const offset of [-30, -8, 0, 5, 12, 40]) {
      const start = addWeeks(state.date, offset);
      const finish = addWeeks(start, 6);
      const busy = busyPeople(state, start, finish);
      for (const id of everyone) {
        expect(busy.has(id)).toBe(Boolean(scheduleConflict(state, id, start, finish)));
        if (busy.has(id)) booked += 1;
      }
    }
    expect(booked).toBeGreaterThan(0);
  });
});
