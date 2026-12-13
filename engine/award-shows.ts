/** How much a prize counts. Rank orders them on screen and scales what a win does. */
export type AwardLevel = "top" | "major" | "small";

export type AwardShow = {
  id: string;
  name: string;
  /** The name people use, for chips and tables. */
  short: string;
  week: number;
  /** Nominations are announced this many weeks before the night. */
  notice: number;
  level: AwardLevel;
  kind: "film" | "tv" | "film_tv" | "razzie";
};

export const AWARD_SHOW_LIST: AwardShow[] = [
  { id: "globes", name: "Golden Globes", short: "Golden Globes", week: 3, notice: 2, level: "major", kind: "film_tv" },
  { id: "gotham", name: "Gotham Awards", short: "Gothams", week: 4, notice: 2, level: "small", kind: "film" },
  { id: "critics", name: "Critics Circle Awards", short: "Critics Circle", week: 5, notice: 2, level: "small", kind: "film" },
  { id: "peoples", name: "People's Choice Awards", short: "People's Choice", week: 6, notice: 2, level: "small", kind: "film_tv" },
  { id: "dga", name: "Directors Guild Awards", short: "Directors Guild", week: 6, notice: 2, level: "major", kind: "film_tv" },
  { id: "bafta", name: "BAFTAs", short: "BAFTAs", week: 7, notice: 2, level: "major", kind: "film" },
  { id: "sag", name: "SAG Awards", short: "SAG Awards", week: 8, notice: 2, level: "major", kind: "film_tv" },
  { id: "spirit", name: "Independent Spirit Awards", short: "Spirit Awards", week: 9, notice: 2, level: "small", kind: "film" },
  { id: "saturn", name: "Saturn Awards", short: "Saturns", week: 10, notice: 2, level: "small", kind: "film" },
  { id: "oscars", name: "Academy Awards", short: "Oscars", week: 11, notice: 3, level: "top", kind: "film" },
  { id: "razzies", name: "Golden Raspberry Awards", short: "Razzies", week: 11, notice: 3, level: "small", kind: "razzie" },
  { id: "baftatv", name: "BAFTA Television Awards", short: "BAFTA TV", week: 19, notice: 3, level: "major", kind: "tv" },
  { id: "emmys", name: "Emmy Awards", short: "Emmys", week: 37, notice: 3, level: "top", kind: "tv" },
];

export const LEVEL_NAMES: Record<AwardLevel, string> = { top: "Top prize", major: "Major award", small: "Smaller award" };

/** Older results carry no level, so it comes from the show. Festival prizes are small ones. */
export function levelOf(ceremonyIdOrName: string): AwardLevel {
  const show = AWARD_SHOW_LIST.find((row) => row.id === ceremonyIdOrName || row.name === ceremonyIdOrName);
  return show?.level ?? "small";
}

export const LEVEL_RANK: Record<AwardLevel, number> = { top: 0, major: 1, small: 2 };
