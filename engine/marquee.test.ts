import { describe, expect, it } from "vitest";
import { cleanNationality, gamePopularity, ICONS, KNOWN, standingFor, STARS, foldName } from "./marquee";
import { fameFromStar, isEligible, seedStats } from "./people";
import { fixtureCatalog } from "./fixture";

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

  it("does not offer anyone under 18", () => {
    expect(isEligible({ ...actor({ id: 1 }), birthday: "2010-01-01", deathday: null }, "today", 2026)).toBe(false);
    expect(isEligible({ ...actor({ id: 1 }), birthday: "2000-01-01", deathday: null }, "today", 2026)).toBe(true);
  });
});
