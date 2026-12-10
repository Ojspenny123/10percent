import { describe, expect, it } from "vitest";
import { cleanNationality, gamePopularity, ICONS, KNOWN, standingFor, STARS, foldName } from "./marquee";
import { fameFromStar, isEligible, openingProfile, seedStats } from "./people";
import { fixtureCatalog } from "./fixture";
import { signClient } from "./actions";
import { createGame } from "./create";
import { addWeeks, firstFreeStart, scheduleConflict } from "./schedule";
import type { GameState } from "./types";

const actor = (over: { id: number }) => ({ ...fixtureCatalog().actors[0]!, ...over });

describe("marquee", () => {
  it("opens listed names in their tier whatever TMDB traffic says", () => {
    const tier = (standing: "icon" | "star" | "known" | "unlisted", popularity: number) =>
      [1, 2, 3, 4, 5, 6, 7].map((id) => fameFromStar(seedStats({ ...actor({ id }), standing, popularity, creditCount: 200 }).stats.starPower, 0));
    expect(new Set(tier("icon", 3))).toEqual(new Set(["Icon"]));
    expect(new Set(tier("star", 3))).toEqual(new Set(["A-list"]));
    expect(new Set(tier("known", 3))).toEqual(new Set(["Known"]));
    expect(tier("unlisted", 90)).not.toContain("A-list");
  });

  it("ranks icons over stars over everyone else", () => {
    expect(gamePopularity("icon", 1)).toBeGreaterThan(gamePopularity("star", 60));
    expect(gamePopularity("known", 1)).toBeGreaterThan(gamePopularity("unlisted", 90));
  });

  it("has no name in two lists", () => {
    const all = [...ICONS, ...STARS, ...KNOWN].map(foldName);
    expect(new Set(all).size).toBe(all.length);
  });

  it("matches names with or without accents", () => {
    expect(standingFor("Timothee Chalamet")).toBe("star");
    expect(standingFor("Nobody Atall")).toBe("unlisted");
  });

  it("folds birthplace spellings into one country", () => {
    expect(cleanNationality("日本 东京")).toBe("Japan");
    expect(cleanNationality("U.S.")).toBe("USA");
    expect(cleanNationality("England UK")).toBe("UK");
    expect(cleanNationality("USSR [now Ukraine]")).toBe("Ukraine");
    expect(cleanNationality("West Germany [now Germany]")).toBe("Germany");
    expect(cleanNationality("British Crown Colony [now China]")).toBe("Hong Kong");
    expect(cleanNationality("-")).toBeNull();
  });

  it("keeps film and TV star power in line with overall standing", () => {
    const person = { ...actor({ id: 3 }), standing: "unlisted" as const, popularity: 5, creditCount: 30, movieCredits: { count: 40, avgRating: 7, recent: 20, titles: [] }, tvCredits: { count: 40, avgRating: 7, recent: 20, titles: [] } };
    const star = seedStats(person).stats.starPower;
    const profile = openingProfile(person, 2026);
    expect(Math.max(profile.filmStar, profile.tvStar)).toBe(star);
  });

  it("does not offer anyone under 18", () => {
    expect(isEligible({ ...actor({ id: 1 }), birthday: "2010-01-01", deathday: null }, "today", 2026)).toBe(false);
    expect(isEligible({ ...actor({ id: 1 }), birthday: "2000-01-01", deathday: null }, "today", 2026)).toBe(true);
  });
});

describe("big names", () => {
  it("will not sign with a brand new agency", () => {
    const catalog = fixtureCatalog();
    const star = catalog.actors[5]!;
    star.standing = "star";
    const state = createGame({ agencyName: "New Shop", era: "today", seed: 4, catalog });
    state.rivals.forEach((rival) => (rival.notableIds = []));
    state.clients = [];
    const result = signClient(state, catalog, star.id, { commission: 5, years: 2, exclusive: true, exitClause: true });
    expect(result.ok).toBe(false);
    expect(result.message).toContain("reputation 22");
  });
});

describe("firstFreeStart", () => {
  it("moves a booking past everything already on the calendar", () => {
    const from = { year: 2027, week: 1 };
    const hold = (id: number, week: number, year: number) => ({ id: `h${id}`, personId: 1, start: { year, week }, end: { year, week: week + 10 }, reason: "x", kind: "franchise" as const });
    // Four years of ten-week gaps, none long enough for twelve weeks.
    const holds = [2027, 2028, 2029, 2030].flatMap((year) => [hold(year, 1, year), hold(year + 100, 21, year), hold(year + 200, 41, year)]);
    const state = { projects: [], holds } as unknown as GameState;
    const start = firstFreeStart(state, 1, from, 12);
    expect(scheduleConflict(state, 1, start, addWeeks(start, 12))).toBeNull();
    expect(start.year).toBeGreaterThanOrEqual(2030);
  });
});
