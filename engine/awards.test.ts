import { describe, expect, it } from "vitest";
import { AWARD_SHOW_LIST } from "./award-shows";
import { closeNight, odds, tickAwards } from "./awards";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { advanceWeeks } from "./turn";
import type { GameState } from "./types";

const catalog = fixtureCatalog();
const fresh = (seed: number) => createGame({ agencyName: "Envelope", era: "today", seed, catalog });
const play = (state: GameState, weeks: number) => {
  for (let week = 0; week < weeks; week++) state = advanceWeeks(state, catalog, 1, { autoResolveEvents: true }).state;
  return state;
};

describe("award odds", () => {
  it("never makes the favourite a certainty", () => {
    const shares = odds([99, 70, 68, 66, 66], "top");
    expect(shares[0]).toBeCloseTo(0.45);
    expect(shares.reduce((sum, share) => sum + share, 0)).toBeCloseTo(1);
    expect(Math.min(...shares.slice(1))).toBeGreaterThan(0.1);
  });
});

describe("an awards season", () => {
  it("announces nominations, then holds each night with a proper field", () => {
    let state = fresh(4);
    const oscars = AWARD_SHOW_LIST.find((show) => show.id === "oscars")!;
    while (!(state.date.year === 2027 && state.date.week === oscars.week - oscars.notice)) state = play(state, 1);
    const round = state.nominations!.find((r) => r.ceremonyId === "oscars")!;
    expect(round.categories.at(-1)!.category).toBe("Best Picture");
    expect(state.awards.some((a) => a.ceremonyId === "oscars" && a.year === 2027)).toBe(false);
    state = play(state, oscars.notice);
    const records = state.awards.filter((a) => a.ceremonyId === "oscars" && a.year === 2027);
    expect(records.length).toBe(round.categories.length);
    for (const record of records) {
      expect(record.nominees.length, record.category).toBeGreaterThanOrEqual(2);
      expect(record.nominees.length).toBeLessThanOrEqual(5);
    }
    expect(records.map((r) => r.nominees.map((n) => n.name).join()).sort()).toEqual(round.categories.map((c) => c.nominees.map((n) => n.name).join()).sort());
    expect(state.nights?.some((night) => night.ceremonyId === "oscars")).toBe(true);
  }, 60_000);

  it("tells you about a win whether you skip the night or move on", () => {
    const state = fresh(8);
    const client = state.clients[0]!;
    client.agency = "player";
    const nominee = { projectId: "", personId: client.personId, name: client.name, title: "A Film" };
    state.awards = [{ id: "a", ceremonyId: "oscars", ceremony: "Academy Awards", year: state.date.year, category: "Best Lead Actor", nominees: [nominee], winnerIndex: 0 }];
    const night = { ceremonyId: "oscars", name: "Academy Awards", year: state.date.year, week: state.date.week, yours: true };

    state.nights = [night];
    expect(closeNight(state, "oscars", state.date.year)).toContain(`${client.name} won Best Lead Actor`);
    expect(state.nights).toEqual([]);
    expect(state.inbox[0]!.body).toContain(client.name);

    state.inbox = [];
    state.nights = [{ ...night, week: state.date.week - 1 }];
    tickAwards(state, catalog);
    expect(state.nights).toEqual([]);
    expect(state.inbox.some((item) => item.title === `Academy Awards ${state.date.year}: results`)).toBe(true);
  });
});
