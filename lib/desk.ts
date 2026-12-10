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
