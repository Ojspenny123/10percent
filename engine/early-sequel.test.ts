import { describe, expect, it } from "vitest";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { attachCast, attachDirector, chooseConcept, developProduction, financeProduction } from "./productions";
import { sequelBlock, startSequel } from "./studio-actions";
import { absWeek } from "./schedule";
import type { GameState, Production } from "./types";

const catalog = fixtureCatalog();

function financed() {
  let state: GameState = createGame({ agencyName: "Xx", era: "today", seed: 5, catalog });
  state.agency.cash = 900_000_000;
  state = developProduction(state, "Drama", "mid", 6, 8).state;
  const id = state.productions![state.productions!.length - 1]!.id;
  state = chooseConcept(state, id, 0).state;
  state = attachDirector(state, catalog, id, catalog.directors[0]!.id).state;
  const cast = attachCast(state, catalog, id, catalog.actors[0]!.id, "Lead", 5_000_000);
  expect(cast.ok).toBe(true);
  state = cast.state;
  const done = financeProduction(state, id, "cash");
  expect(done.message).toMatch(/financed/);
  return { state: done.state, id };
}

describe("sequels before release", () => {
  it("are blocked until the film is financed", () => {
    const state = createGame({ agencyName: "Xx", era: "today", seed: 5, catalog });
    const production = { id: "p1", projectId: null, stage: "packaging" } as unknown as Production;
    expect(sequelBlock(state, production)).toMatch(/Finance the film first/);
  });

  it("can be planned once financed, shooting after the first wraps and opening after it", () => {
    const { state, id } = financed();
    const first = state.productions!.find((row) => row.id === id)!;
    expect(sequelBlock(state, first)).toBeNull();
    const result = startSequel(state, catalog, id);
    expect(result.ok).toBe(true);
    const next = result.state.productions!.find((row) => row.stage === "packaging" && row.sequelNumber === 2)!;
    const project = state.projects.find((row) => row.id === first.projectId)!;
    expect(absWeek(next.shootStart!)).toBeGreaterThanOrEqual(absWeek(project.shootStart) + project.shootWeeks);
    // Only one next film at a time.
    expect(sequelBlock(result.state, first)).toMatch(/already under way/);
    // Financing the sequel puts it after the first film.
    let s = result.state;
    s = attachDirector(s, catalog, next.id, catalog.directors[0]!.id).state;
    const done = financeProduction(s, next.id, "cash");
    expect(done.ok).toBe(true);
    {
      const sequel = done.state.projects.find((row) => row.sequelNumber === 2 && row.franchiseId === (project.franchiseId ?? project.id))!;
      expect(absWeek(sequel.release)).toBeGreaterThan(absWeek(project.release));
    }
  });
});
