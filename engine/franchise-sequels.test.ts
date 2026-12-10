import { describe, expect, it } from "vitest";
import { signClient } from "./actions";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { absWeek, addWeeks } from "./schedule";
import { advanceWeeks } from "./turn";
import type { GameState } from "./types";

const catalog = fixtureCatalog();

function locked(seed: number, weeksAhead: number): { state: GameState; personId: number } {
  let state = createGame({ agencyName: "Paper Lantern", era: "today", seed, catalog });
  const personId = catalog.actors.find((actor) => !state.clients.some((client) => client.personId === actor.id))!.id;
  state = signClient(state, catalog, personId, { commission: 10, years: 8, exclusive: true, exitClause: false }).state;
  const client = state.clients.find((row) => row.personId === personId)!;
  const prep = addWeeks(state.date, weeksAhead);
  client.franchises = [{ id: "proto", title: "Protocol", films: [{ number: 2, prep, shootWeeks: 12, fee: 9_000_000, status: "held" }] }];
  state.holds.push({ id: "hold_x", personId, start: prep, end: addWeeks(prep, 15), reason: "Protocol franchise film 2", kind: "franchise", projectId: "fr_proto_2" });
  return { state, personId };
}

function sequel(state: GameState, personId: number) {
  return state.offers.find((offer) => offer.personId === personId && state.projects.find((project) => project.id === offer.projectId)?.franchiseId === "proto");
}

describe("a franchise hold", () => {
  it("becomes an offer on the held dates", () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const start = locked(seed, 14);
      const held = start.state.holds.find((hold) => hold.id === "hold_x")!.start;
      const state = advanceWeeks(start.state, catalog, 1, { autoResolveEvents: true }).state;
      const offer = sequel(state, start.personId);
      expect(offer?.fee).toBe(9_000_000);
      expect(absWeek(state.projects.find((project) => project.id === offer!.projectId)!.prepStart)).toBe(absWeek(held));
      expect(state.holds.some((hold) => hold.id === "hold_x")).toBe(false);
    }
  }, 30_000);

  it("rescues a hold that is already running with no film", () => {
    const start = locked(7, -2);
    const state = advanceWeeks(start.state, catalog, 1, { autoResolveEvents: true }).state;
    const offer = sequel(state, start.personId)!;
    expect(absWeek(state.projects.find((project) => project.id === offer.projectId)!.prepStart)).toBeGreaterThan(absWeek(state.date));
    expect(state.holds.some((hold) => hold.id === "hold_x")).toBe(false);
  }, 30_000);
});
