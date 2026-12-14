import { describe, expect, it } from "vitest";
import { FIRST_NAMES, LAST_NAMES, TITLE_PARTS } from "./constants";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { franchiseTitle } from "./franchise-continuity";
import { advanceWeeks } from "./turn";

const catalog = fixtureCatalog();

describe("names", () => {
  it("the made-up name and title pools are large and have no repeats", () => {
    expect(FIRST_NAMES.length).toBeGreaterThanOrEqual(150);
    expect(LAST_NAMES.length).toBeGreaterThanOrEqual(120);
    expect(new Set(FIRST_NAMES).size).toBe(FIRST_NAMES.length);
    expect(new Set(LAST_NAMES).size).toBe(LAST_NAMES.length);
    for (const [genre, parts] of Object.entries(TITLE_PARTS)) {
      for (const list of [parts.a, parts.b, parts.c]) expect(list.length, genre).toBeGreaterThanOrEqual(10);
    }
  });

  it("every sequel is named Franchise: Subtitle, however many films there are", () => {
    const state = createGame({ agencyName: "Xx", era: "today", seed: 3, catalog });
    const titles = new Set<string>();
    for (let salt = 0; salt < 200; salt++) {
      const title = franchiseTitle(state, salt % 2 ? "Iron Harbor" : "Iron Harbor: Reckoning", "Action", salt);
      expect(title.startsWith("Iron Harbor: ")).toBe(true);
      expect(title.split(":")).toHaveLength(2);
      titles.add(title);
      state.usedTitles.push(title.toLowerCase());
    }
    expect(titles.size).toBe(200);
  });

  it("sequels that come up during play follow the rule", () => {
    for (const seed of [1, 2, 3]) {
      let state = createGame({ agencyName: "Xx", era: "today", seed, catalog });
      for (let week = 0; week < 150; week++) state = advanceWeeks(state, catalog, 1, { autoResolveEvents: true }).state;
      for (const film of state.projects.filter((p) => p.kind === "film" && p.sequelNumber > 1)) {
        const first = state.projects.find((p) => p.kind === "film" && (p.franchiseId ?? p.id) === (film.franchiseId ?? film.id) && p.sequelNumber === 1);
        if (!first) continue;
        expect(film.title.startsWith(`${first.title.split(":")[0]}: `), film.title).toBe(true);
      }
    }
  }, 180_000);
});
