/** A short record of what the player decided and what drove the result. */
import { absWeek } from "./schedule";
import type { DecisionRecord, GameState } from "./types";

const KEEP = 200;

export function usd(value: number): string {
  return value >= 1_000_000 ? `$${(value / 1_000_000).toFixed(1)}M` : value >= 1_000 ? `$${Math.round(value / 1_000)}K` : `$${value}`;
}

export function logDecision(state: GameState, kind: DecisionRecord["kind"], title: string, choice: string, controllable: string[], chance: string[] = [], outcome?: string): void {
  state.decisionLog ??= [];
  state.decisionLog.unshift({ id: `dec_${++state.seq}`, date: { ...state.date }, kind, title, choice, controllable, chance, outcome });
  if (state.decisionLog.length > KEEP) state.decisionLog.length = KEEP;
}

/** Plain weeks-left wording for a deadline. */
export function weeksLeftLabel(now: { year: number; week: number }, end: { year: number; week: number } | null | undefined): string {
  if (!end) return "";
  const left = absWeek(end) - absWeek(now);
  if (left < 0) return "closed";
  if (left === 0) return "closes this week";
  if (left === 1) return "1 week left";
  return `${left} weeks left`;
}

/** What runs out in the next few weeks, so the player sees it before pressing Next week. */
export function expiringSoon(state: GameState, within = 2): string[] {
  const now = absWeek(state.date);
  const rows: string[] = [];
  const offers = state.offers.filter((offer) => offer.status === "pending" && absWeek(offer.expires) - now <= within && absWeek(offer.expires) - now >= 0);
  if (offers.length) rows.push(`${offers.length} offer${offers.length === 1 ? "" : "s"} close${offers.length === 1 ? "s" : ""} within ${within} weeks`);
  const contracts = state.clients.filter((client) => {
    if (client.agency !== "player" || !client.contract) return false;
    const end = absWeek(client.contract.start) + client.contract.termYears * 52 - now;
    return end >= 0 && end <= within * 2;
  });
  if (contracts.length) rows.push(`${contracts.length} contract${contracts.length === 1 ? "" : "s"} end${contracts.length === 1 ? "s" : ""} within ${within * 2} weeks`);
  const proposals = state.partnerProposals?.length ?? 0;
  if (proposals) rows.push(`${proposals} partner proposal${proposals === 1 ? "" : "s"} waiting`);
  return rows;
}
