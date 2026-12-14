import { plannedRelease } from "@/engine/studio";
import { absWeek } from "@/engine/schedule";
import type { Client, GameState } from "@/engine/types";

/** Reputation needed for each agency tier. Mirrors agencyTier in engine/people. */
const TIERS = [
  [22, "Rising"],
  [40, "Established"],
  [60, "Major"],
  [80, "Powerhouse"],
] as const;

export function seasonGoal(state: GameState): { title: string; detail: string; progress: number } {
  const reputation = state.agency.reputation;
  const next = TIERS.find(([needed]) => reputation < needed);
  if (!next) return { title: "Stay on top", detail: `Reputation ${reputation}. You are a Powerhouse.`, progress: 100 };
  const index = TIERS.indexOf(next);
  const floor = index === 0 ? 0 : TIERS[index - 1]![0];
  return {
    title: `Become a ${next[1]} agency`,
    detail: `Reputation ${reputation} of ${next[0]}`,
    progress: Math.round(((reputation - floor) / (next[0] - floor)) * 100),
  };
}

/** What a client is hoping for, in one line. */
export function clientWant(client: Client): string {
  if (client.mood === "Furious" || client.mood === "Unhappy") return "Wants to feel looked after again";
  if (client.nextPreference === "prestige") return "Wants a prestige part next";
  if (client.nextPreference === "commercial") return "Wants a hit next";
  return "Open to anything good";
}

/** Money in and out since the previous week. */
export function recentMoney(state: GameState): { label: string; amount: number }[] {
  const since = absWeek(state.date) - 1;
  return state.ledger.filter((entry) => absWeek(entry.date) >= since && entry.label !== "Opening cash" && entry.amount !== 0);
}

export type SlateRow = {
  id: string;
  title: string;
  stage: "Planning" | "Shooting" | "In post" | "Waiting" | "Out now";
  /** Opening date, planned or fixed. */
  opens: { year: number; week: number };
  weeksAway: number;
  fixed: boolean;
  tier: string;
  sequel?: number;
  href: string;
};

/** Own films in order of opening date: released in the last few weeks first, then coming up. */
export function productionSlate(state: GameState): SlateRow[] {
  const now = absWeek(state.date);
  const rows: SlateRow[] = [];
  for (const production of state.productions ?? []) {
    if (production.stage === "abandoned") continue;
    const project = state.projects.find((row) => row.id === production.projectId);
    let opens: SlateRow["opens"];
    let fixed = false;
    let stage: SlateRow["stage"] = "Planning";
    if (project && (production.stage === "financed" || production.stage === "released")) {
      opens = project.release;
      fixed = true;
      const shootStart = absWeek(project.shootStart);
      stage = project.ended || absWeek(project.release) <= now ? "Out now" : now < shootStart ? "Waiting" : now < shootStart + project.shootWeeks ? "Shooting" : "In post";
    } else if (production.shootStart) {
      opens = plannedRelease(production, production.shootStart);
    } else continue;
    const weeksAway = absWeek(opens) - now;
    // Films that opened a while ago live on the Productions page.
    if (weeksAway < -6) continue;
    const title = project?.title ?? (production.conceptIndex == null ? `New ${production.genre.toLowerCase()} film` : production.concepts[production.conceptIndex]?.title ?? "Untitled");
    rows.push({ id: production.id, title, stage, opens, weeksAway, fixed, tier: production.tier, sequel: production.sequelNumber && production.sequelNumber > 1 ? production.sequelNumber : undefined, href: `/productions/${production.id}` });
  }
  return rows.sort((a, b) => absWeek(a.opens) - absWeek(b.opens));
}
