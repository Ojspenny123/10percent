import { describe, expect, it } from "vitest";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { minWeeksBetweenPremieres } from "./results";
import { absWeek } from "./schedule";
import { advanceWeeks } from "./turn";

const catalog = fixtureCatalog();

describe("how often a show comes back", () => {
  it("a full season is yearly, a short one can return sooner, and seasons never shrink below six", () => {
    expect(minWeeksBetweenPremieres(22)).toBe(52);
    expect(minWeeksBetweenPremieres(10)).toBe(52);
    expect(minWeeksBetweenPremieres(8)).toBeLessThan(52);
    let long = 0;
    let twice = 0;
    for (const seed of [1, 2, 3, 4]) {
      let state = createGame({ agencyName: "Xx", era: "today", seed, catalog });
      for (let week = 0; week < 52 * 7; week++) state = advanceWeeks(state, catalog, 1, { autoResolveEvents: true }).state;
      for (const show of state.projects.filter((p) => p.kind === "series")) {
        const byYear = new Map<number, number>();
        show.seasons.forEach((season, index) => {
          byYear.set(season.premiere.year, (byYear.get(season.premiere.year) ?? 0) + 1);
          if (index === 0) return;
          const earlier = show.seasons[index - 1]!;
          const gap = absWeek(season.premiere) - absWeek(earlier.premiere);
          expect(gap, `${show.title} season ${season.number}`).toBeGreaterThanOrEqual(minWeeksBetweenPremieres(season.episodes));
          if (earlier.episodes >= 6) expect(season.episodes, `${show.title} season ${season.number}`).toBeGreaterThanOrEqual(6);
          if (season.episodes > 8) long++;
        });
        for (const count of byYear.values()) {
          expect(count).toBeLessThanOrEqual(2);
          if (count === 2) twice++;
        }
      }
    }
    expect(long).toBeGreaterThan(0);
    void twice;
  }, 300_000);
});
