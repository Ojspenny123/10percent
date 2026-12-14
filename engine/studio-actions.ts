import { sideRng } from "./career";
import { book } from "./actions";
import { BUDGETS } from "./constants";
import { franchiseTitle } from "./franchise-continuity";
import { nextId, rememberTitle } from "./generate";
import { clamp } from "./people";
import { actorBusy, directorBusy, firstOpenStart } from "./production-dates";
import { attachCast, attachDirector, marketFee } from "./productions";
import { int } from "./rng";
import { absWeek, addWeeks } from "./schedule";
import { ownSeries, tierLock } from "./studio";
import type { ActionResult, BudgetTier, Catalog, GameState, MarketingPush, Production, ReleaseSlot } from "./types";

const TIERS: BudgetTier[] = ["micro-indie", "indie", "mid", "studio", "tentpole"];

export function rewriteCost(tier: BudgetTier): number {
  const spec = BUDGETS[tier];
  return Math.max(5_000, Math.round((spec.min + spec.max) / 200 / 1000) * 1000);
}

export const MAX_REWRITES = 2;

/** Pays for another draft, which makes the script better. */
export function rewriteScript(input: GameState, productionId: string): ActionResult {
  const state = structuredClone(input);
  const production = state.productions?.find((row) => row.id === productionId);
  const concept = production?.concepts[production.conceptIndex ?? -1];
  if (!production || !concept || production.stage !== "packaging") return { ok: false, state: input, message: "Rewrites happen before the film is greenlit." };
  if ((production.rewrites ?? 0) >= MAX_REWRITES) return { ok: false, state: input, message: "Two rewrites is the limit. Any more and it gets worse." };
  const cost = rewriteCost(production.tier);
  if (state.agency.cash < cost) return { ok: false, state: input, message: `A rewrite costs $${cost.toLocaleString("en-US")}.` };
  book(state, -cost, `Rewrite · ${concept.title}`, "production");
  const gain = int(sideRng(state, 820 + (production.rewrites ?? 0) + state.seq), 5, 12);
  concept.scriptQuality = clamp(concept.scriptQuality + gain, 1, 99);
  production.rewrites = (production.rewrites ?? 0) + 1;
  return { ok: true, state, message: `The new draft is better. Script is now ${concept.scriptQuality}.`, href: `/productions/${productionId}` };
}

export function setReleasePlan(input: GameState, productionId: string, patch: { push?: MarketingPush; slot?: ReleaseSlot }): ActionResult {
  const state = structuredClone(input);
  const production = state.productions?.find((row) => row.id === productionId);
  if (!production || production.stage !== "packaging") return { ok: false, state: input, message: "The release plan is set before the film is greenlit." };
  if (patch.push) production.push = patch.push;
  if (patch.slot) production.slot = patch.slot;
  return { ok: true, state, message: "Release plan updated. The forecast has moved with it.", href: `/productions/${productionId}` };
}

/** Why there cannot be a sequel to this film right now, or null if there can. */
export function sequelBlock(state: GameState, production: Production): string | null {
  const project = state.projects.find((row) => row.id === production.projectId);
  if (!project || (production.stage !== "released" && production.stage !== "financed")) return "Finance the film first, then you can plan the next one.";
  if (project.cancelled) return "That film was cancelled.";
  if (production.distribution === "sale") return "You sold this one, so the sequel is not yours to make.";
  const franchiseId = project.franchiseId ?? project.id;
  const later = (state.productions ?? []).find(
    (row) => row.id !== production.id && row.franchiseId === franchiseId && row.stage !== "abandoned" && (row.sequelNumber ?? 1) > project.sequelNumber,
  );
  if (later) return "The next film in this series is already under way.";
  return null;
}

/** Sets up the next film in one of your series, with the same people where they are free. */
export function startSequel(input: GameState, catalog: Catalog, productionId: string, tier?: BudgetTier): ActionResult {
  const original = input.productions?.find((row) => row.id === productionId);
  if (!original) return { ok: false, state: input, message: "That film is gone." };
  const block = sequelBlock(input, original);
  if (block) return { ok: false, state: input, message: block };
  const project = input.projects.find((row) => row.id === original.projectId)!;
  const wanted = tier && TIERS.includes(tier) ? tier : original.tier;
  const lock = wanted === original.tier ? null : tierLock(input, wanted);
  if (lock) return { ok: false, state: input, message: lock };
  const cost = 8_000;
  if (input.agency.cash < cost) return { ok: false, state: input, message: "Writing the sequel costs $8,000." };

  let state = structuredClone(input);
  book(state, -cost, `Development · ${project.title} sequel`, "production");
  const franchiseId = project.franchiseId ?? project.id;
  const first = ownSeries(state, franchiseId)[0]?.project ?? project;
  const number = project.sequelNumber + 1;
  const genre = original.genre;
  const rng = sideRng(state, 830 + number + state.seq);
  const old = original.concepts[original.conceptIndex ?? 0]!;
  const title = franchiseTitle(state, first.title, genre, 840 + number + state.seq);
  rememberTitle(state, title);
  const lead = project.cast.find((member) => member.role === "Lead") ?? project.cast[0];
  const weeks = original.shootWeeks;
  const keep = project.cast.filter((member) => member.active && !member.writtenOut);
  const diaries = [...keep.map((member) => actorBusy(state, member.personId)), ...(project.directorId ? [directorBusy(state, project.directorId)] : [])];
  // A sequel announced before the first film is out starts once that one has wrapped.
  const wrap = absWeek(project.shootStart) + project.shootWeeks + 2;
  const start = firstOpenStart(state, diaries, weeks, Math.max(absWeek(state.date) + 10, wrap)) ?? Math.max(absWeek(state.date) + 16, wrap);
  const id = nextId(state, "prod");
  state.productions!.unshift({
    id,
    projectId: null,
    stage: "packaging",
    genre,
    tier: wanted,
    concepts: [{ title, logline: `${lead?.character ?? "The old crew"} returns after ${project.title}.`, hook: old.hook, scriptQuality: clamp(old.scriptQuality + int(rng, -10, 8), 20, 99) }],
    conceptIndex: 0,
    hookRevealed: false,
    directorId: null,
    directorName: "",
    directorFee: 0,
    directorPull: 40,
    directorAcclaim: 50,
    cast: [],
    shootInWeeks: start - absWeek(state.date),
    shootStart: addWeeks(state.date, start - absWeek(state.date)),
    shootWeeks: weeks,
    plan: null,
    investorShare: 0,
    distributorFee: wanted === "micro-indie" ? 0.3 : wanted === "indie" ? 0.25 : wanted === "tentpole" ? 0.15 : 0.2,
    distribution: "undecided",
    salePrice: 0,
    marketing: 0,
    budget: 0,
    events: [],
    sleeper: false,
    librarySold: false,
    franchiseId,
    sequelNumber: number,
    push: original.push,
    slot: original.slot,
  });
  if (project.directorId) {
    const result = attachDirector(state, catalog, id, project.directorId);
    if (result.ok) state = result.state;
  }
  const missing: string[] = [];
  for (const member of [...keep].sort((a, b) => a.billing - b.billing)) {
    const client = state.clients.find((row) => row.personId === member.personId);
    const market = client ? marketFee(client, member.role, wanted, genre) : member.fee;
    // Coming back costs more than last time.
    const result = attachCast(state, catalog, id, member.personId, member.role, Math.max(market, Math.round(member.fee * 1.2)));
    if (!result.ok) {
      missing.push(member.name);
      continue;
    }
    state = result.state;
    const returning = state.productions!.find((row) => row.id === id)!.cast.find((row) => row.personId === member.personId)!;
    returning.character = member.character;
  }
  return { ok: true, state, message: `${title} is set up.${missing.length ? ` Not coming back for now: ${missing.join(", ")}.` : " The whole cast is back."}`, href: `/productions/${id}` };
}
