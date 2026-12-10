import { describe, expect, it } from "vitest";
import { signClient } from "./actions";
import { createGame } from "./create";
import { migrateFranchises } from "./franchise-continuity";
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

describe("sequel continuity", () => {
  function withOriginal() {
    const start = locked(3, 14);
    const base = start.state.projects.find((project) => project.kind === "film" && project.cast.length > 1)!;
    const client = start.state.clients.find((row) => row.personId === start.personId)!;
    const original = structuredClone(base);
    original.id = "proto";
    original.title = "Protocol";
    original.genres = ["Action"];
    original.sequelNumber = 1;
    original.franchiseId = undefined;
    original.cast.push({ ...original.cast[0]!, personId: client.personId, name: client.name, character: "Marcus Hart", role: "Co-lead", billing: 2, isPlayerClient: true, writtenOut: false, active: true });
    start.state.projects.push(original);
    return { ...start, original };
  }

  it("keeps the character, genre, director and part", () => {
    const start = withOriginal();
    const state = advanceWeeks(start.state, catalog, 1, { autoResolveEvents: true }).state;
    const offer = sequel(state, start.personId)!;
    const film = state.projects.find((project) => project.id === offer.projectId)!;
    expect(offer.character).toBe("Marcus Hart");
    expect(offer.role).toBe("Co-lead");
    expect(film.genres).toEqual(["Action"]);
    expect(film.directorName).toBe(start.original.directorName);
    expect(film.studio).toBe(start.original.studio);
    expect(film.title).not.toBe("Protocol");
    expect(film.title).not.toMatch(/Part \d|\bII\b/);
  }, 30_000);

  it("renames a numbered sequel that has not come out", () => {
    const start = withOriginal();
    const state = advanceWeeks(start.state, catalog, 1, { autoResolveEvents: true }).state;
    const film = state.projects.find((project) => project.id === sequel(state, start.personId)!.projectId)!;
    film.title = "Protocol: Part 2";
    state.franchiseModel = 1;
    migrateFranchises(state);
    expect(film.title).not.toContain("Part 2");
    expect(film.franchiseId).toBe("proto");
  }, 30_000);

  it("puts right a sequel already in a save", () => {
    const start = withOriginal();
    const state = advanceWeeks(start.state, catalog, 1, { autoResolveEvents: true }).state;
    const offer = sequel(state, start.personId)!;
    const film = state.projects.find((project) => project.id === offer.projectId)!;
    offer.character = "Someone Else";
    film.openRole!.character = "Someone Else";
    film.genres = ["Romance"];
    delete state.franchiseModel;
    migrateFranchises(state);
    expect(offer.character).toBe("Marcus Hart");
    expect(film.genres).toEqual(["Action"]);
  }, 30_000);
});
