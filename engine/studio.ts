import { aftermarketBest } from "./aftermarket";
import { OWN_FILM_AFTERMARKET, PARTNER_CUT, financeQuote, settleFilm } from "./film-money";
import { runWaterfall, streamingIncome, type WaterfallTalent } from "./money";
import { productionWindow } from "./production-dates";
import { filmNumbers, profitLabelFor } from "./results";
import { absWeek, addWeeks } from "./schedule";
import type { BudgetTier, FinancePlan, GameDate, GameState, ProfitLabel, Production, Project, ReleaseSlot } from "./types";

// ---------- Studio level ----------

export type StudioRecord = { released: number; profitable: number; hits: number; boxOffice: number; earned: number };

export function studioRecord(state: GameState): StudioRecord {
  const record: StudioRecord = { released: 0, profitable: 0, hits: 0, boxOffice: 0, earned: 0 };
  for (const production of state.productions ?? []) {
    if (production.stage !== "released" || !production.settlement) continue;
    const project = state.projects.find((row) => row.id === production.projectId);
    const earned = production.settlement.net + (production.merch ?? 0);
    record.released += 1;
    record.earned += earned;
    record.boxOffice += project?.totalGross ?? 0;
    if (earned > 0) record.profitable += 1;
    if (project?.profitLabel === "hit" || project?.profitLabel === "blockbuster") record.hits += 1;
  }
  return record;
}

export type Level = { name: string; tier: BudgetTier; films: string; profitable: number; hits: number; cash: number };

/** Each level opens a bigger budget, by track record or by money in the bank. */
export const LEVELS: Level[] = [
  { name: "Start-up", tier: "indie", films: "Micro and low budget", profitable: 0, hits: 0, cash: 0 },
  { name: "Independent", tier: "mid", films: "Mid budget", profitable: 1, hits: 0, cash: 750_000 },
  { name: "Mini-studio", tier: "studio", films: "Studio pictures", profitable: 2, hits: 1, cash: 2_000_000 },
  { name: "Major studio", tier: "tentpole", films: "Blockbusters", profitable: 3, hits: 2, cash: 2_000_000 },
];

export function levelOpen(state: GameState, level: Level, record = studioRecord(state)): boolean {
  if (level.profitable === 0) return true;
  return (record.profitable >= level.profitable && record.hits >= level.hits) || state.agency.cash >= level.cash;
}

export function levelNeed(level: Level): string {
  const money = level.cash >= 1_000_000 ? `$${level.cash / 1_000_000}M` : `$${level.cash / 1000}K`;
  return `${level.profitable} profitable film${level.profitable === 1 ? "" : "s"}${level.hits ? ` including ${level.hits} hit${level.hits === 1 ? "" : "s"}` : ""}, or ${money} in the bank`;
}

/** Why a budget level cannot be developed yet, or null if it can. */
export function tierLock(state: GameState, tier: BudgetTier): string | null {
  const level = LEVELS.find((row) => row.tier === tier);
  if (!level || levelOpen(state, level)) return null;
  return `${level.films} open up with ${levelNeed(level)}.`;
}

// ---------- Release plan ----------

export const SLOTS: { id: ReleaseSlot; name: string; week: number; best: string[]; up: number; down: number }[] = [
  { id: "asap", name: "As soon as it is ready", week: 0, best: [], up: 1, down: 1 },
  { id: "summer", name: "Summer", week: 24, best: ["Action", "Superhero", "Animation", "Family", "Science Fiction", "Sci-Fi", "Fantasy", "Adventure", "Comedy"], up: 1.2, down: 0.9 },
  { id: "halloween", name: "Halloween", week: 42, best: ["Horror", "Thriller", "Mystery"], up: 1.25, down: 0.92 },
  { id: "holidays", name: "Christmas", week: 50, best: ["Family", "Animation", "Fantasy", "Musical", "Romance", "Romantic Comedy"], up: 1.18, down: 1.02 },
];

export function postWeeksFor(tier: BudgetTier): number {
  return tier === "tentpole" || tier === "studio" ? 20 : 12;
}

/** The opening date: when it is ready, or the next time the chosen season comes round after that. */
export function plannedRelease(production: Production, shootStart: GameDate): GameDate {
  const ready = addWeeks(shootStart, production.shootWeeks + postWeeksFor(production.tier));
  const slot = SLOTS.find((row) => row.id === (production.slot ?? "asap"))!;
  if (!slot.week) return ready;
  return { year: ready.week > slot.week ? ready.year + 1 : ready.year, week: slot.week };
}

export function slotBoost(slot: ReleaseSlot | undefined, genre: string, release: GameDate): number {
  const row = SLOTS.find((item) => item.id === (slot ?? "asap"))!;
  // Nobody goes to the cinema in late January.
  if (row.id === "asap") return release.week >= 2 && release.week <= 7 ? 0.92 : 1;
  return row.best.includes(genre) ? row.up : row.down;
}

// ---------- Franchises ----------

const AFTER: Record<ProfitLabel, number> = { blockbuster: 0.3, hit: 0.2, modest: 0.08, disappointment: -0.05, flop: -0.15, bomb: -0.25 };

/** Released films of one of your series, in order. */
export function ownSeries(state: GameState, franchiseId: string): { production: Production; project: Project }[] {
  return (state.productions ?? [])
    .flatMap((production) => {
      const project = state.projects.find((row) => row.id === production.projectId);
      return project && (project.franchiseId ?? project.id) === franchiseId ? [{ production, project }] : [];
    })
    .sort((a, b) => a.project.sequelNumber - b.project.sequelNumber);
}

/** What the series name does to the next film's opening. */
export function brandBoost(state: GameState, production: Production): { boost: number; notes: string[] } {
  if (!production.franchiseId) return { boost: 1, notes: [] };
  const earlier = ownSeries(state, production.franchiseId).filter((row) => row.project.totalGross != null && row.project.sequelNumber < (production.sequelNumber ?? 2));
  const last = earlier[earlier.length - 1];
  if (!last) return { boost: 1, notes: [] };
  const notes: string[] = [];
  let boost = 1 + AFTER[last.project.profitLabel ?? "modest"];
  notes.push(boost >= 1 ? `The audience from ${last.project.title} adds ${Math.round((boost - 1) * 100)}% to the opening.` : `${last.project.title} put people off. The opening starts ${Math.round((1 - boost) * 100)}% down.`);
  const star = earlier[0]!.project.cast.find((member) => member.role === "Lead");
  if (star && !production.cast.some((member) => member.personId === star.personId)) {
    boost -= 0.12;
    notes.push(`Without ${star.name} the opening drops 12%.`);
  }
  // Long series cool a little, never enough on their own to sink a well-liked one.
  const tired = Math.min(0.15, Math.max(0, (production.sequelNumber ?? 2) - 4) * 0.03);
  if (tired) {
    boost -= tired;
    notes.push(`Part ${production.sequelNumber} of a series: audiences are tiring.`);
  }
  return { boost: Math.max(0.6, boost), notes };
}

export function releaseBoost(state: GameState, production: Production, release: GameDate): number {
  return slotBoost(production.slot, production.genre, release) * brandBoost(state, production).boost;
}

const TOYS = ["Action", "Superhero", "Animation", "Family", "Fantasy", "Science Fiction", "Sci-Fi", "Adventure"];

export function sellsMerch(genre: string): boolean {
  return TOYS.includes(genre);
}

/** Toys and tie-ins on a hit in a genre that sells them. Each sequel sells a bit more. */
export function merchandise(project: Project): number {
  if (!sellsMerch(project.genres[0] ?? "") || (project.profitLabel !== "hit" && project.profitLabel !== "blockbuster")) return 0;
  const rate = project.profitLabel === "blockbuster" ? 0.1 : 0.05;
  return Math.round((project.totalGross ?? 0) * rate * (1 + 0.2 * (project.sequelNumber - 1)));
}

// ---------- Forecast ----------

export type ForecastCase = { gross: number; opening: number; critic: number; label: ProfitLabel; profit: number };
export type Forecast = { release: GameDate; budget: number; marketing: number; upfront: number; /** Worldwide box office needed to get your money back, before disc and streaming sales. */ breakEven: number; /** Most that disc, streaming and TV sales could add on the likely run. */ aftermarket: number; low: ForecastCase; likely: ForecastCase; high: ForecastCase; tips: string[] };

const LUCK = {
  low: { opening: 0.84, critic: -6, audience: -6, overseas: 0.88 },
  likely: { opening: 1.01, critic: 0, audience: 0, overseas: 1 },
  high: { opening: 1.18, critic: 6, audience: 6, overseas: 1.12 },
};

/** What this package should do if it were released as it stands. Needs a director and a lead. */
export function forecastFilm(state: GameState, production: Production, plan: FinancePlan = "cash"): Forecast | null {
  const concept = production.concepts[production.conceptIndex ?? -1];
  if (!concept || !production.directorId || !production.cast.some((member) => member.role === "Lead" || member.role === "Co-lead")) return null;
  const made = state.projects.find((row) => row.id === production.projectId);
  const quote = financeQuote(state, production, production.plan ?? plan);
  const budget = made?.budget ?? quote.negative;
  const marketing = made?.marketing ?? quote.marketing;
  const release = made?.release ?? plannedRelease(production, productionWindow(state, production).shootStart);
  const draft = {
    id: made?.id ?? "forecast",
    kind: "film" as const,
    cast: production.cast,
    genres: [production.genre],
    budget,
    marketing,
    marketingNorm: made?.marketingNorm ?? Math.round(quote.marketing / (production.push === "event" ? 1.6 : production.push === "lean" ? 0.6 : 1)),
    releaseBoost: made?.releaseBoost ?? releaseBoost(state, production, release),
    directorName: production.directorName,
    directorPull: production.directorPull,
    directorAcclaim: production.directorAcclaim,
    scriptQuality: made?.scriptQuality ?? concept.scriptQuality,
    release,
    sequelNumber: production.sequelNumber ?? 1,
  } as unknown as Project;
  const talent: WaterfallTalent[] = production.cast.map((member) => ({
    personId: member.personId,
    name: member.name,
    upfront: member.fee,
    style: member.backendStyle ?? "none",
    points: member.backend,
    bonuses: member.bonuses ?? [],
    isPlayerClient: member.isPlayerClient,
    commissionRate: member.commissionRate ?? 10,
  }));
  const partner = quote.plan === "partner";
  let extra = { rentals: 0.5, other: 0, gross: 0, critic: 50, audience: 50 };
  const run = (luck: (typeof LUCK)["low"], remember = false): ForecastCase => {
    const numbers = filmNumbers(state, draft, luck);
    const label = profitLabelFor(numbers.total, budget, marketing);
    const streaming = OWN_FILM_AFTERMARKET[production.tier] * streamingIncome({ budget, tier: production.tier, genre: production.genre, critic: numbers.critic, audience: numbers.audience, hook: draft.scriptQuality });
    const surplus = runWaterfall({ domestic: numbers.domestic, international: numbers.international, streaming, budget, marketing, distributorRate: quote.plan === "studio" ? Math.max(0.25, production.distributorFee) : production.distributorFee, investorShare: quote.investorShare, talent }).agencyProfit;
    const money = partner
      ? Math.max(0, surplus) + quote.producerFee
      : settleFilm({ surplus, budget, marketing, funded: quote.funded, loanPrincipal: quote.loan, loanBalance: quote.loan }).net;
    if (remember) extra = { rentals: (numbers.domestic * 0.5 + numbers.international * 0.6) / Math.max(1, numbers.total), other: streaming * 0.8, gross: numbers.total, critic: numbers.critic, audience: numbers.audience };
    const merch = merchandise({ ...draft, totalGross: numbers.total, profitLabel: label } as Project) * (partner ? PARTNER_CUT : 1);
    return { gross: Math.round(numbers.total), opening: Math.round(numbers.opening), critic: Math.round(numbers.critic), label, profit: Math.round(money + merch) };
  };
  const lead = production.cast.filter((member) => member.role === "Lead" || member.role === "Co-lead");
  const star = lead.reduce((sum, member) => sum + member.starPower, 0) / lead.length;
  const tips: string[] = [];
  if (star < 55) tips.push("A bigger name in the lead would lift the opening most.");
  if (draft.scriptQuality < 65) tips.push("The script is thin. A rewrite lifts reviews and how long it lasts.");
  if (production.directorPull < 55) tips.push("A director people turn out for would add to the opening.");
  const slot = SLOTS.find((row) => row.id === (production.slot ?? "asap"))!;
  const better = SLOTS.find((row) => row.best.includes(production.genre));
  if (better && !slot.best.includes(production.genre)) tips.push(`${production.genre} does best released at ${better.name === "Summer" ? "summer" : better.name}.`);
  tips.push(...brandBoost(state, production).notes);
  if (absWeek(release) > absWeek(state.date) && sellsMerch(production.genre)) tips.push("If it is a hit, this genre also sells merchandise.");
  const big = production.tier === "studio" || production.tier === "tentpole";
  const fee = quote.plan === "studio" ? Math.max(0.25, production.distributorFee) : production.distributorFee;
  const need = quote.plan === "partner" ? 0 : budget + marketing - extra.other;
  const breakEven = Math.max(0, Math.round(need / Math.max(0.05, extra.rentals * (1 - fee)) / 1000) * 1000);
  const aftermarket = quote.plan === "partner" ? 0 : aftermarketBest({ id: production.id, tier: production.tier, genre: production.genre, budget, gross: extra.gross, critic: extra.critic, audience: extra.audience, hook: draft.scriptQuality, keep: 1 - quote.investorShare });
  return { release: draft.release, budget, marketing, upfront: quote.upfront, low: run(big ? { ...LUCK.low, opening: 0.68 } : LUCK.low), likely: run(LUCK.likely, true), high: run(LUCK.high), tips, breakEven, aftermarket };
}

export function qualityWord(value: number): string {
  return value >= 80 ? "Excellent" : value >= 65 ? "Strong" : value >= 50 ? "Decent" : "Weak";
}

