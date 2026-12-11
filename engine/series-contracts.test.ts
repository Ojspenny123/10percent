import { describe, expect, it } from "vitest";
import { acceptOffer } from "./actions";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { personBlocks } from "./schedule";
import { repairSeriesLocks } from "./series-contracts";
import { advanceWeeks } from "./turn";
import type { GameState } from "./types";

const catalog = fixtureCatalog();

/** A client signed to six guaranteed seasons of a show. */
function signedUp(seed: number): { state: GameState; personId: number; projectId: string } | null {
  let state = createGame({ agencyName: "Paper Lantern", era: "today", seed, catalog });
  const client = state.clients[0]!;
  const personId = client.personId;
  client.agency = "player";
  client.fame = "Known";
  client.medium = "TV";
  client.contract = { commission: 10, start: { ...state.date }, termYears: 12, exclusive: true, exitClause: true };
  for (let week = 0; week < 120; week++) {
    const offer = state.offers.find((row) => row.personId === personId && row.status === "pending" && row.pay === "episode" && !row.renewal);
    if (offer) {
      offer.deal = { style: "guaranteed", seasons: 6, annualBump: 0.05 };
      const done = acceptOffer(state, offer.id, true);
      if (done.ok) {
        done.state.projects.find((row) => row.id === offer.projectId)!.format = "sitcom";
        return { state: done.state, personId, projectId: offer.projectId };
      }
    }
    for (const row of state.offers) if (row.personId === personId && row.status === "pending") row.status = "declined";
    state = advanceWeeks(state, catalog, 1, { autoResolveEvents: true }).state;
  }
  return null;
}

describe("guaranteed TV deals", () => {
  it("keep the actor on for the next season and do not block the years in between", () => {
    let checked = 0;
    for (let seed = 1; seed <= 25 && checked < 3; seed++) {
      const start = signedUp(seed);
      if (!start) continue;
      let state = start.state;
      expect(state.holds.some((hold) => hold.kind === "series")).toBe(false);
      for (let week = 0; week < 150; week++) {
        const show = state.projects.find((row) => row.id === start.projectId)!;
        const star = state.clients.find((row) => row.personId === start.personId)!;
        if (star.agency !== "player" || show.cancelled || show.ended || show.seasons.length > 1) break;
        state = advanceWeeks(state, catalog, 1, { autoResolveEvents: true }).state;
      }
      const show = state.projects.find((row) => row.id === start.projectId)!;
      if (show.seasons.length < 2) continue;
      checked += 1;
      const member = show.cast.find((row) => row.personId === start.personId)!;
      expect(member.writtenOut).toBe(false);
      expect(member.seriesDeal!.seasonsServed).toBe(2);
      const weeks = personBlocks(state, start.personId).filter((block) => block.projectId === show.id).reduce((sum, block) => sum + block.end - block.start + 1, 0);
      expect(weeks).toBeLessThan(60);
    }
    expect(checked).toBeGreaterThan(0);
  }, 120_000);

  it("bring back an actor the old block wrote out", () => {
    let start: ReturnType<typeof signedUp> = null;
    for (let seed = 1; seed <= 25 && !start; seed++) start = signedUp(seed);
    const { state, personId, projectId } = start!;
    const show = state.projects.find((row) => row.id === projectId)!;
    const member = show.cast.find((row) => row.personId === personId)!;
    const first = show.seasons[0]!;
    show.seasons = [first, { ...first, number: 2, renewal: "renewed" }, { ...first, number: 3, renewal: "pending", prepStart: { year: state.date.year + 1, week: 1 }, shootStart: { year: state.date.year + 1, week: 4 }, premiere: { year: state.date.year + 1, week: 30 } }];
    Object.assign(member, { writtenOut: true, active: false, exit: "Could not return: other work clashed with the shoot", lastSeason: 1 });
    state.holds.push({ id: "old_lock", personId, start: state.date, end: { year: state.date.year + 4, week: 1 }, reason: `Multi-season lock · ${show.title}`, kind: "series", projectId });
    repairSeriesLocks(state);
    expect(state.holds.some((hold) => hold.kind === "series")).toBe(false);
    expect(member).toMatchObject({ writtenOut: false, active: true, missed: [2] });
    expect(member.blocks!.length).toBeGreaterThan(0);
  });
});
