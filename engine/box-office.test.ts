import { describe, expect, it } from "vitest";
import { takings } from "./box-office";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { addWeeks } from "./schedule";

describe("box office", () => {
  it("builds week by week and ends on the final figure", () => {
    const state = createGame({ agencyName: "Takings", era: "today", seed: 3, catalog: fixtureCatalog() });
    const film = state.projects.find((project) => project.kind === "film" && project.totalGross)!;
    film.historical = false;
    film.release = { ...state.date };
    const totals = Array.from({ length: film.weeklyGross.length }, (_, week) => takings(film, addWeeks(state.date, week)).total);
    for (let i = 1; i < totals.length; i++) expect(totals[i]!).toBeGreaterThan(totals[i - 1]!);
    expect(totals.at(-1)).toBe(film.totalGross);
    expect(takings(film, state.date).running).toBe(true);
    expect(takings(film, addWeeks(state.date, 30)).running).toBe(false);
  });
});
