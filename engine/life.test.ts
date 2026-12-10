import { describe, expect, it } from "vitest";
import { acceptOffer } from "./actions";
import { livingCatalog, newYearForPeople } from "./careers";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { packageDirectors, packageOffer, pitchRole, sendScout, setGoal, tickLife } from "./life";
import { clientFromCatalog } from "./people";
import { addWeeks } from "./schedule";
import { advanceWeeks } from "./turn";
import type { GameState } from "./types";

function game() {
  const catalog = fixtureCatalog();
  const state = createGame({ agencyName: "Life", era: "today", seed: 13, catalog });
  const client = clientFromCatalog(catalog.actors[0]!, "player", state.date, null);
  client.contract = { commission: 10, start: { ...state.date }, termYears: 5, exclusive: true, exitClause: false };
  state.clients = [client];
  return { catalog, state, client };
}

describe("new features", () => {
  it("brings back three unknowns from a scouting trip", () => {
    const { catalog, state } = game();
    const sent = sendScout(state, "seoul");
    expect(sent.ok).toBe(true);
    sent.state.date = addWeeks(sent.state.date, 6);
    tickLife(sent.state);
    expect(sent.state.scoutFinds).toHaveLength(3);
    const ids = livingCatalog(sent.state, catalog).actors.map((person) => person.id);
    for (const find of sent.state.scoutFinds!) expect(ids).toContain(find.personId);
  });

  it("adds new faces at the new year", () => {
    const { catalog, state } = game();
    state.date = { year: 2027, week: 1 };
    newYearForPeople(state, catalog);
    expect(state.newcomers).toHaveLength(10);
    expect(new Set(state.newcomers!.map((person) => person.id)).size).toBe(10);
  });

  it("can land a pitch, and package a director onto the offer", () => {
    const { catalog, state, client } = game();
    client.stats.starPower = 99;
    client.stats.talent = 99;
    const director = clientFromCatalog(catalog.actors[1]!, "player", state.date, null);
    director.contract = { ...client.contract! };
    director.primaryFocus = "Director";
    director.directingAptitude = 99;
    state.clients.push(director);
    state.agency.reputation = 90;
    let now: GameState = state;
    for (let week = 0; week < 40 && !now.offers.some((offer) => offer.status === "pending"); week++) {
      const call = now.castingCalls![0];
      if (call) now = pitchRole(now, catalog, call.id, client.personId).state;
      if (!now.offers.some((offer) => offer.status === "pending")) {
        now.date = addWeeks(now.date, 4);
        tickLife(now);
      }
    }
    const offer = now.offers.find((row) => row.status === "pending" && row.personId === client.personId)!;
    expect(offer).toBeDefined();
    expect(packageDirectors(now, offer).length).toBeGreaterThan(0);
    let packed = packageOffer(now, offer.id, director.personId).state;
    const project = packed.projects.find((row) => row.id === offer.projectId)!;
    expect(project.packageTried).toBe(true);
    if (project.packaged) {
      packed = acceptOffer(packed, offer.id, true).state;
      expect(packed.ledger.some((row) => row.label.startsWith("Packaging fee"))).toBe(true);
    }
  });

  it("rewards a delivered career plan once", () => {
    const { state, client } = game();
    const planned = setGoal(state, client.personId, "tv").state;
    const mine = planned.clients[0]!;
    mine.tvStar = 80;
    mine.loyalty = 40;
    tickLife(planned);
    expect(mine.loyalty).toBe(55);
    tickLife(planned);
    expect(mine.loyalty).toBe(55);
  });

  it("runs four years with all of it switched on", () => {
    const { catalog, state } = game();
    let now: GameState = state;
    for (let year = 0; year < 4; year++) now = advanceWeeks(now, catalog, 52, { autoResolveEvents: true }).state;
    expect(now.newcomers!.length).toBeGreaterThan(0);
  });
});
