import { isWorldCinema, type Standing } from "@/engine/marquee";
import type { FameTier } from "@/engine/types";

export type Scouted = {
  id: number;
  age: number | null;
  fame: FameTier;
  rating: number;
  nationality: string | null;
  standing: Standing;
  agency: "player" | "rival" | "unsigned";
};

/** One-tap scouting filters. */
export const CHIPS = [
  ["rising", "Rising now"],
  ["alist", "A-list"],
  ["awards", "Awards bait"],
  ["affordable", "Unsigned and affordable"],
  ["world", "World cinema"],
  ["shortlist", "Shortlist"],
] as const;

export function matchesChip(chip: string, row: Scouted, shortlist: number[]): boolean {
  switch (chip) {
    case "rising":
      return row.age != null && row.age <= 30 && row.fame !== "A-list" && row.fame !== "Icon";
    case "alist":
      return row.fame === "A-list" || row.fame === "Icon";
    case "awards":
      return row.rating >= 7;
    case "affordable":
      return row.agency === "unsigned" && (row.fame === "Unknown" || row.fame === "Working");
    case "world":
      return isWorldCinema(row.nationality, row.standing);
    case "shortlist":
      return shortlist.includes(row.id);
    default:
      return true;
  }
}
