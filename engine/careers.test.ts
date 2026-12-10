import { describe, expect, it } from "vitest";
import { applySeasonEffects, livingCatalog, markProgress, newYearForPeople } from "./careers";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { clientFromCatalog, seedStats } from "./people";
import { addWeeks } from "./schedule";
import { advanceWeeks } from "./turn";
import type { GameState, Project, Season } from "./types";

function game() {
  const catalog = fixtureCatalog();
  const state = createGame({ agencyName: "Years", era: "today", seed: 7, catalog });
  const person = catalog.actors[0]!;
  const client = clientFromCatalog({ ...person, birthday: "2004-03-01" }, "player", state.date, null);
  state.clients = [client];
  return { catalog, state, client };
}

describe("careers over time", () => {
  it("improves a young actor at the new year and wears down an old one", () => {
    const { catalog, state, client } = game();
    state.date = { year: 2027, week: 1 };
    const before = { ...client.stats };
    newYearForPeople(state, catalog);
    expect(client.stats.talent).toBeGreaterThan(before.talent);
    client.birthday = "1955-01-01";
    const star = client.stats.starPower;
    state.date = { year: 2028, week: 1 };
    newYearForPeople(state, catalog);
    expect(client.stats.starPower).toBeLessThan(star);
  });

  it("moves unsigned actors without touching the shared catalog", () => {
    const { catalog, state } = game();
    const frozen = JSON.stringify(catalog);
    state.date = { year: 2027, week: 1 };
    newYearForPeople(state, catalog);
    expect(state.world!.up.length).toBeGreaterThan(0);
    const living = livingCatalog(state, catalog);
    const riser = living.actors.find((person) => person.id === state.world!.up[0])!;
    const original = catalog.actors.find((person) => person.id === riser.id)!;
    expect(seedStats(riser).stats.starPower).toBeGreaterThan(seedStats(original).stats.starPower);
    expect(livingCatalog(state, living)).toBe(living);
    expect(JSON.stringify(catalog)).toBe(frozen);
  });

  it("raises TV standing after a hit season", () => {
    const { state, client } = game();
    const project = { title: "Hit", cast: [{ personId: client.personId, role: "Series Regular", active: true, writtenOut: false }] } as unknown as Project;
    const before = client.tvStar;
    applySeasonEffects(state, project, { number: 1, criticScore: 85, renewal: "renewed" } as Season);
    expect(client.tvStar).toBeGreaterThan(before);
  });

  it("remembers older numbers so the card can show a change", () => {
    const { state, client } = game();
    markProgress(state);
    client.stats.talent += 5;
    state.date = addWeeks(state.date, 30);
    markProgress(state);
    expect(client.stats.talent - client.marks![0]!.v.Talent!).toBe(5);
  });

  it("plays six years without breaking", () => {
    const catalog = fixtureCatalog();
    let state: GameState = createGame({ agencyName: "Long", era: "today", seed: 9, catalog });
    for (let year = 0; year < 6; year++) state = advanceWeeks(state, catalog, 52, { autoResolveEvents: true }).state;
    expect(state.date.year).toBeGreaterThanOrEqual(2031);
    for (const client of state.clients) for (const value of Object.values(client.stats)) expect(value).toBeGreaterThanOrEqual(1);
  });
});
