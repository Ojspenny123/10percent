import { describe, expect, it } from "vitest";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { attachCast, attachDirector, chooseConcept, developProduction } from "./productions";
import { setShootDates, productionWindow } from "./production-dates";
import { absWeek, addWeeks, scheduleConflict } from "./schedule";
import type { GameState } from "./types";

const catalog = fixtureCatalog();

function setup(seed: number) {
  let state: GameState = createGame({ agencyName: "Xx", era: "today", seed, catalog });
  state.agency.cash = 500_000_000;
  const made = developProduction(state, "Drama", "mid", 6, 8);
  expect(made.ok).toBe(true);
  state = made.state;
  const production = state.productions![state.productions!.length - 1]!;
  state = chooseConcept(state, production.id, 0).state;
  return { state, id: production.id };
}

describe("own productions and other bookings", () => {
  it("a director on hold cannot be attached for those dates", () => {
    const { state, id } = setup(31);
    const director = { personId: catalog.directors[0]!.id };
    const window = productionWindow(state, state.productions!.find((row) => row.id === id)!);
    state.holds.push({ id: "h1", personId: director.personId, start: addWeeks(window.shootStart, -1), end: addWeeks(window.shootStart, 6), reason: "On a break", kind: "break" });
    const result = attachDirector(state, catalog, id, director.personId);
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/On a break/);
    const clear = attachDirector(state, catalog, id, catalog.directors[1]!.id);
    expect(clear.message).toMatch(/attached/);
  });

  it("moving the dates onto a director's hold is refused", () => {
    const { state, id } = setup(32);
    const director = { personId: catalog.directors[0]!.id };
    const attached = attachDirector(state, catalog, id, director.personId);
    expect(attached.ok).toBe(true);
    const next = attached.state;
    const now = absWeek(next.date);
    next.holds.push({ id: "h2", personId: director.personId, start: addWeeks(next.date, 20), end: addWeeks(next.date, 30), reason: "Franchise hold", kind: "franchise" });
    const result = setShootDates(next, id, now + 24, 8);
    expect(result.ok).toBe(false);
    expect(result.message).toMatch(/is on/);
  });

  it("someone lined up for your own picture gets no overlapping offer", () => {
    const { state, id } = setup(33);
    const client = { personId: catalog.actors[0]!.id };
    const attached = attachCast(state, catalog, id, client.personId, "Lead", 5_000_000);
    expect(attached.ok).toBe(true);
    const next = attached.state;
    const window = productionWindow(next, next.productions!.find((row) => row.id === id)!);
    const clash = scheduleConflict(next, client.personId, window.prepStart, addWeeks(window.shootStart, 4));
    expect(clash).not.toBeNull();
    expect(clash!.message).toMatch(/own pictures/);
    const clear = scheduleConflict(next, client.personId, addWeeks(window.finish, 10), addWeeks(window.finish, 14));
    expect(clear).toBeNull();
  });
});
