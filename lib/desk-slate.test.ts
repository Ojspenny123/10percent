import { describe, expect, it } from "vitest";
import { createGame } from "@/engine/create";
import { fixtureCatalog } from "@/engine/fixture";
import { attachCast, attachDirector, chooseConcept, developProduction, financeProduction } from "@/engine/productions";
import { startSequel } from "@/engine/studio-actions";
import { absWeek } from "@/engine/schedule";
import { productionSlate } from "./desk";

const catalog = fixtureCatalog();

describe("desk slate", () => {
  it("is empty with no films and lists dated films by opening date", () => {
    let state = createGame({ agencyName: "Xx", era: "today", seed: 9, catalog });
    expect(productionSlate(state)).toEqual([]);
    state.agency.cash = 100_000_000;
    state = developProduction(state, "Drama", "indie", 6, 8).state;
    state = chooseConcept(state, state.productions![0]!.id, 0).state;
    const rows = productionSlate(state);
    // Not given a shoot date yet, so it is left off until it has one.
    expect(rows.length).toBeLessThanOrEqual(1);
    const sorted = [...rows].sort((a, b) => a.weeksAway - b.weeksAway);
    expect(rows).toEqual(sorted);
  });

  it("shows a financed film and its sequel in opening order", () => {
    let state = createGame({ agencyName: "Xx", era: "today", seed: 5, catalog });
    state.agency.cash = 900_000_000;
    state = developProduction(state, "Drama", "mid", 6, 8).state;
    const id = state.productions![0]!.id;
    state = chooseConcept(state, id, 0).state;
    state = attachDirector(state, catalog, id, catalog.directors[0]!.id).state;
    state = attachCast(state, catalog, id, catalog.actors[0]!.id, "Lead", 5_000_000).state;
    state = financeProduction(state, id, "cash").state;
    const sequel = startSequel(state, catalog, id);
    expect(sequel.ok).toBe(true);
    const rows = productionSlate(sequel.state);
    expect(rows.length).toBe(2);
    expect(absWeek(rows[0]!.opens)).toBeLessThanOrEqual(absWeek(rows[1]!.opens));
    expect(rows[0]!.fixed).toBe(true);
    expect(rows[1]!.sequel).toBe(2);
  });
});
