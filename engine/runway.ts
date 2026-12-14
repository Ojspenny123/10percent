import { STAFF_INFO } from "./constants";
import { staffWeekly } from "./v7";
import type { GameState } from "./types";

export type Runway = {
  /** Rent, salaries and upkeep that leave every four weeks. */
  monthly: number;
  /** Whole weeks the cash would last on those costs alone. null when there are no costs. */
  weeks: number | null;
  /** Commission and profit already scheduled to arrive. A date can still move. */
  scheduledIn: number;
  assumptions: string;
};

export function cashRunway(state: GameState): Runway {
  const salaries = state.agency.staff.reduce((sum, member) => sum + STAFF_INFO[member.role].weekly * member.level * 4, 0);
  const monthly = Math.round(state.agency.rent + salaries + staffWeekly(state) * 4);
  const pending = (state.payouts ?? []).filter((payout) => !payout.paid);
  const scheduledIn = pending.reduce((sum, payout) => sum + (payout.kind === "profit" ? payout.amount : Math.round((payout.amount * payout.commissionRate) / 100)), 0);
  const weeks = monthly > 0 ? Math.max(0, Math.floor((state.agency.cash / monthly) * 4)) : null;
  return {
    monthly,
    weeks,
    scheduledIn,
    assumptions: "Counts only the costs we know about (rent, salaries, upkeep). It assumes no new work and leaves out the money still to come, which can arrive late.",
  };
}
