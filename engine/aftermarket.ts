import { streamingIncome } from "./money";
import { absWeek } from "./schedule";
import type { BudgetTier, GameDate, Production, Project } from "./types";

/** What an own film can still be sold for once the cinemas are done with it. */
export type AftermarketKind = "home_video" | "licence" | "tv";

export type AftermarketOption = {
  id: string;
  kind: AftermarketKind;
  name: string;
  blurb: string;
  /** Paid out of your pocket today. */
  cost: number;
  /** Total the buyers pay, before investors or a studio take their share. */
  gross: number;
  /** What reaches the agency after the share, before cost. */
  price: number;
  /** Weeks after the sale that each part of the money arrives. */
  schedule: { weeks: number; share: number }[];
};

export type AftermarketRow = { kind: AftermarketKind; title: string; blurb: string; opensAfter: number; options: AftermarketOption[] };

/** Weeks after opening that each market is ready to buy. */
export const WINDOWS: Record<AftermarketKind, number> = { home_video: 12, licence: 20, tv: 40 };

const FAN_GENRES = ["Horror", "Science Fiction", "Sci-Fi", "Superhero", "Fantasy", "Animation", "Action", "Family"];
const BUYERS = ["Lumen Plus", "Harbour Stream", "Northlight", "Cinder TV", "Pocket Cinema", "Eastgate Play"];

function salt(id: string): number {
  let hash = 7;
  for (let i = 0; i < id.length; i++) hash = (hash * 31 + id.charCodeAt(i)) % 9973;
  return hash;
}

export type AftermarketInput = {
  id: string;
  tier: BudgetTier;
  genre: string;
  budget: number;
  gross: number;
  critic: number;
  audience: number;
  hook: number;
  /** Share of the money that stays with the agency. Investors and studios take the rest. */
  keep: number;
};

/** The base figure every market is a multiple of: what a film like this is worth to a platform. */
function base(input: AftermarketInput): number {
  return streamingIncome({ budget: input.budget, tier: input.tier, genre: input.genre, critic: input.critic, audience: input.audience, hook: input.hook });
}

export function aftermarketRows(input: AftermarketInput): AftermarketRow[] {
  const b = base(input);
  const quality = (input.critic + input.audience) / 200;
  const sold = (value: number) => Math.round(value / 100) * 100;
  const keep = (value: number) => Math.round(value * input.keep);
  const fan = FAN_GENRES.includes(input.genre);
  const disc = (0.6 * b + 0.04 * input.gross) * (0.5 + input.audience / 100);
  const standard = sold(disc * 0.9);
  const collectorLift = input.audience >= 65 || (fan && input.audience >= 50) ? 1.45 : 1.08;
  const collector = sold(disc * 0.9 * collectorLift);
  const buyers = [0, 1, 2].map((i) => BUYERS[(salt(input.id) + i * 2) % BUYERS.length]!);
  const worth = b * (0.65 + 0.7 * quality);
  const jitter = (n: number) => 0.92 + ((salt(input.id) + n * 17) % 17) / 100;
  const short = sold(worth * 0.8 * jitter(1));
  const mid = sold(worth * 1.25 * jitter(2));
  const forever = sold(worth * 1.7 * jitter(3));
  const tv = sold(b * 0.45 * (0.7 + input.audience / 150));
  const row = (id: string, kind: AftermarketKind, name: string, blurb: string, grossPrice: number, cost: number, schedule: { weeks: number; share: number }[]): AftermarketOption =>
    ({ id, kind, name, blurb, cost, gross: grossPrice, price: keep(grossPrice), schedule });
  return [
    {
      kind: "home_video",
      title: "DVD and Blu-ray",
      blurb: "Press discs and sell them to shops and fans. Strong audiences and fan genres sell more.",
      opensAfter: WINDOWS.home_video,
      options: [
        row("disc_standard", "home_video", "Standard edition", "One disc, plain case.", standard, Math.round(standard * 0.12), [{ weeks: 4, share: 0.4 }, { weeks: 12, share: 0.35 }, { weeks: 26, share: 0.25 }]),
        row("disc_collector", "home_video", "Collector's edition", collectorLift > 1.1 ? "Extras and a box set. Fans of this one will pay for it." : "Extras and a box set. Not many people are fans of this one, so it adds little.", collector, Math.round(standard * 0.35), [{ weeks: 4, share: 0.4 }, { weeks: 12, share: 0.35 }, { weeks: 26, share: 0.25 }]),
      ],
    },
    {
      kind: "licence",
      title: "Streaming licence",
      blurb: "A platform pays to show it. You can sign only one deal, so pick the length.",
      opensAfter: WINDOWS.licence,
      options: [
        row("licence_short", "licence", `${buyers[0]}, one year`, "Smallest cheque. The rights come back to you after a year.", short, 0, [{ weeks: 1, share: 0.6 }, { weeks: 26, share: 0.4 }]),
        row("licence_mid", "licence", `${buyers[1]}, three years`, "The usual deal.", mid, 0, [{ weeks: 1, share: 0.6 }, { weeks: 26, share: 0.4 }]),
        row("licence_forever", "licence", `${buyers[2]}, buy-out`, "Biggest cheque. They own the streaming rights for good.", forever, 0, [{ weeks: 1, share: 0.7 }, { weeks: 26, share: 0.3 }]),
      ],
    },
    {
      kind: "tv",
      title: "TV and airlines",
      blurb: "Broadcasters and airlines buy older films cheaply. Slow, steady, and on top of everything else.",
      opensAfter: WINDOWS.tv,
      options: [row("tv_package", "tv", "Broadcast and airline package", "A bundle of channels and airlines.", tv, 0, [{ weeks: 1, share: 0.5 }, { weeks: 20, share: 0.5 }])],
    },
  ];
}

export function optionFor(input: AftermarketInput, kind: AftermarketKind, optionId: string): AftermarketOption | undefined {
  return aftermarketRows(input).find((row) => row.kind === kind)?.options.find((option) => option.id === optionId);
}

export function inputFor(production: Production, project: Project): AftermarketInput {
  const concept = production.concepts[production.conceptIndex ?? -1];
  return {
    id: production.id,
    tier: production.tier,
    genre: project.genres[0] ?? production.genre,
    budget: project.budget,
    gross: project.totalGross ?? 0,
    critic: project.criticScore ?? 50,
    audience: project.audienceScore ?? 50,
    hook: concept?.hook ?? project.scriptQuality,
    keep: 1 - (production.investorShare ?? 0),
  };
}

/** Weeks until a market opens. Zero or less means it is open. */
export function weeksUntil(project: Project, kind: AftermarketKind, now: GameDate): number {
  return WINDOWS[kind] - (absWeek(now) - absWeek(project.release));
}

/** The most the sales could add, taking the best of each market. Used for forecasts and the sell-on page. */
export function aftermarketBest(input: AftermarketInput): number {
  return aftermarketRows(input).reduce((sum, row) => sum + Math.max(...row.options.map((option) => option.price - option.cost)), 0);
}
