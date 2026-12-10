import { describe, expect, it } from "vitest";
import { matchesChip, type Scouted } from "./scouting";
import { parseShortlist, toggleShortlist } from "./shortlist";

const row: Scouted = { id: 7, age: 24, fame: "Working", rating: 7.2, nationality: "Japan", standing: "unlisted", agency: "unsigned" };

describe("scouting chips", () => {
  it("matches a young unsigned world-cinema unknown", () => {
    for (const chip of ["rising", "awards", "affordable", "world"]) expect(matchesChip(chip, row, [])).toBe(true);
    expect(matchesChip("alist", row, [])).toBe(false);
    expect(matchesChip("shortlist", row, [])).toBe(false);
    expect(matchesChip("shortlist", row, [7])).toBe(true);
  });

  it("does not call a listed star world cinema", () => {
    expect(matchesChip("world", { ...row, standing: "star" }, [])).toBe(false);
  });
});

describe("shortlist", () => {
  it("toggles and ignores junk", () => {
    expect(parseShortlist("3.x.-1.9")).toEqual([3, 9]);
    expect(toggleShortlist([3], 9)).toEqual([9, 3]);
    expect(toggleShortlist([9, 3], 9)).toEqual([3]);
    expect(toggleShortlist([3], Number.NaN)).toEqual([3]);
  });
});
