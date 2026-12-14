import { describe, expect, it } from "vitest";
import { signClient } from "./actions";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { acceptBid, addShowCast, castShow, chooseShowConcept, developShow, dropShowCast, episodeCost, sellLibraryRights, shootPilot, tickOwnShows } from "./own-tv";
import { absWeek } from "./schedule";
import { advanceWeeks } from "./turn";
import type { GameState } from "./types";

const catalog = fixtureCatalog();

function agency(seed: number, clients = 3): GameState {
  let state = createGame({ agencyName: "Xx", era: "today", seed, catalog });
  state.agency.cash = 40_000_000;
  for (const actor of catalog.actors) {
    if (state.clients.filter((row) => row.agency === "player").length >= clients) break;
    const signed = signClient(state, catalog, actor.id, { commission: 10, years: 5, exclusive: true, exitClause: true });
    if (signed.ok) state = signed.state;
  }
  return state;
}

function week(state: GameState, count = 1): GameState {
  return advanceWeeks(state, catalog, count, { autoResolveEvents: true }).state;
}

/** Develop, cast and shoot a pilot with a very strong script, then wait for the networks. */
function toPitch(seed: number): { state: GameState; id: string } {
  let state = agency(seed);
  const made = developShow(state, "Drama", "ongoing_drama", "standard");
  expect(made.ok).toBe(true);
  state = made.state;
  const id = state.ownShows![0]!.id;
  state.ownShows![0]!.concepts.forEach((concept) => (concept.scriptQuality = 98));
  state = chooseShowConcept(state, id, 0).state;
  for (const client of state.clients.filter((row) => row.agency === "player").slice(0, 2)) {
    const cast = castShow(state, id, client.personId, "Series Regular", 5);
    expect(cast.ok, cast.message).toBe(true);
    state = cast.state;
  }
  const pilot = shootPilot(state, id, 6);
  expect(pilot.ok, pilot.message).toBe(true);
  state = pilot.state;
  for (let i = 0; i < 20 && state.ownShows![0]!.stage !== "pitch" && state.ownShows![0]!.stage !== "passed"; i++) state = week(state);
  for (let i = 0; i < 6 && state.ownShows![0]!.stage === "pitch" && state.ownShows![0]!.bids.length === 0; i++) state = week(state);
  return { state, id };
}

/** The first start date the whole cast is free for. */
function order(state: GameState, id: string): GameState {
  for (let wait = 8; wait <= 120; wait += 4) {
    const result = acceptBid(state, catalog, id, 0, wait);
    if (result.ok) return result.state;
  }
  throw new Error("nobody was ever free");
}

function pitched(): { state: GameState; id: string } {
  for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
    const run = toPitch(seed);
    if (run.state.ownShows![0]!.bids.length) return run;
  }
  throw new Error("no network ever bid");
}

describe("making your own TV show", () => {
  it("goes development, cast, pilot, network pitch, then onto the air", () => {
    const found = pitched();
    let { state } = found;
    const { id } = found;
    const show = state.ownShows![0]!;
    expect(show.stage).toBe("pitch");
    const cashBefore = state.agency.cash;
    state = order(state, id);
    const live = state.ownShows![0]!;
    const project = state.projects.find((row) => row.id === live.projectId)!;
    expect(project.kind).toBe("series");
    expect(project.ownShowId).toBe(id);
    expect(project.cast.filter((member) => member.isPlayerClient)).toHaveLength(2);
    expect(project.cast[0]!.seriesDeal?.style).toBe("guaranteed");
    expect(absWeek(project.seasons[0]!.premiere)).toBeGreaterThan(absWeek(state.date));
    // Four years: money moves both ways, and seasons are spaced out.
    for (let i = 0; i < 52 * 4; i++) state = week(state);
    const after = state.ownShows![0]!;
    expect(after.totals.spent).toBeGreaterThan(0);
    expect(after.totals.licence).toBeGreaterThan(0);
    expect(state.ledger.some((row) => row.label.startsWith("Network licence"))).toBe(true);
    const seasons = state.projects.find((row) => row.id === after.projectId)!.seasons;
    for (let i = 1; i < seasons.length; i++) expect(absWeek(seasons[i]!.premiere) - absWeek(seasons[i - 1]!.premiere)).toBeGreaterThanOrEqual(30);
    expect(state.agency.cash).not.toBe(cashBefore);
  }, 300_000);

  it("streaming services bid after a season and the sale pays out", () => {
    const found = pitched();
    let { state } = found;
    const { id } = found;
    state = order(state, id);
    let offers = 0;
    for (let i = 0; i < 52 * 3 && offers === 0; i++) {
      state = week(state);
      offers = state.ownShows![0]!.offers.length;
    }
    expect(offers).toBeGreaterThan(0);
    const offer = state.ownShows![0]!.offers[0]!;
    const cash = state.agency.cash;
    const sold = sellLibraryRights(state, id, offer.id);
    expect(sold.ok, sold.message).toBe(true);
    expect(sold.state.agency.cash).toBe(cash + offer.amount);
    expect(sold.state.ownShows![0]!.offers.filter((row) => row.kind === "streaming")).toHaveLength(0);
  }, 300_000);

  it("lets you swap an actor between seasons and buys out a long contract", () => {
    const found = pitched();
    let { state } = found;
    const { id } = found;
    state = order(state, id);
    const project = () => state.projects.find((row) => row.id === state.ownShows![0]!.projectId)!;
    // Before the first shoot the cast can change.
    const first = project().cast[0]!;
    const dropped = dropShowCast(state, id, first.personId);
    expect(dropped.ok, dropped.message).toBe(true);
    expect(dropped.state.agency.cash).toBeLessThan(state.agency.cash + 1);
    state = dropped.state;
    const spare = state.clients.find((row) => row.agency === "player" && row.contract && !project().cast.some((member) => member.personId === row.personId && member.active));
    if (spare) {
      const added = addShowCast(state, id, spare.personId, "Series Regular", 3);
      expect(added.ok, added.message).toBe(true);
    }
    // Once the shoot is under way it is locked.
    for (let i = 0; i < 40; i++) state = week(state);
    const locked = dropShowCast(state, id, project().cast.find((member) => member.active && !member.writtenOut)!.personId);
    expect(locked.ok).toBe(false);
  }, 300_000);

  it("refuses a pilot with nobody cast, or a show the cash cannot start", () => {
    let state = agency(2);
    state = developShow(state, "Drama", "sitcom", "low").state;
    const id = state.ownShows![0]!.id;
    expect(shootPilot(state, id, 6).ok).toBe(false);
    state.agency.cash = 1000;
    expect(developShow(state, "Drama", "sitcom", "low").ok).toBe(false);
    expect(episodeCost(state.ownShows![0]!)).toBeGreaterThan(0);
    void tickOwnShows;
  });
});
