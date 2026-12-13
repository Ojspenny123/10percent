import type { GameState } from "./types";
import { netWorth } from "./money";

export type AgencyGoal = {
  id: string;
  title: string;
  detail: string;
  /** 0 to 100. */
  progress: number;
  done: boolean;
  /** "year" goals reset each January. "legacy" goals run for as long as it takes. */
  span: "year" | "legacy";
};

const pct = (have: number, want: number) => Math.max(0, Math.min(100, Math.round((have / Math.max(1, want)) * 100)));

/**
 * What the agency is chasing. Worked out from the save each time, so nothing is stored and old saves have goals too.
 * Yearly targets scale with last year, so they stay a stretch at any size.
 */
export function agencyGoals(state: GameState): AgencyGoal[] {
  const year = state.date.year;
  const mine = new Set(state.clients.filter((c) => c.agency === "player").map((c) => c.personId));
  const income = (y: number) => state.ledger.filter((e) => e.date.year === y && e.amount > 0 && e.label !== "Opening cash").reduce((sum, e) => sum + e.amount, 0);
  const lastYear = income(year - 1);
  const target = Math.max(500_000, Math.round((lastYear * 1.15) / 100_000) * 100_000);
  const thisYear = income(year);
  const nominated = new Set<number>();
  const winners = new Set<number>();
  let topWins = 0;
  let majorWins = 0;
  let directorWins = 0;
  for (const record of state.awards) {
    const winner = record.nominees[record.winnerIndex];
    for (const [i, nominee] of record.nominees.entries()) {
      if (nominee.personId == null || !mine.has(nominee.personId)) continue;
      if (record.year === year) nominated.add(nominee.personId);
      if (i === record.winnerIndex) {
        winners.add(nominee.personId);
        if (record.level === "top") topWins += 1;
        if (record.level === "major") majorWins += 1;
        if (/Direct/.test(record.category)) directorWins += 1;
      }
    }
    if (winner && winner.personId == null && record.level === "top" && /Picture|Show/.test(record.category) && state.projects.find((p) => p.id === winner.projectId)?.playerInvolved) topWins += 1;
  }
  const roster = mine.size;
  const worth = netWorth(state).total;
  const worthTarget = [1e6, 5e6, 25e6, 100e6, 500e6, 2e9].find((n) => worth < n) ?? worth;
  const icons = state.clients.filter((c) => c.agency === "player" && c.fame === "Icon").length;
  const rep = state.agency.reputation;
  const goals: AgencyGoal[] = [
    { id: "income", span: "year", title: `Take ${money(target)} in ${year}`, detail: `${money(thisYear)} so far. Last year ${money(lastYear)}.`, progress: pct(thisYear, target), done: thisYear >= target },
    { id: "nominations", span: "year", title: `Get 3 clients nominated in ${year}`, detail: `${nominated.size} so far.`, progress: pct(nominated.size, 3), done: nominated.size >= 3 },
    { id: "roster", span: "year", title: "Keep a roster of 12", detail: `${roster} clients.`, progress: pct(roster, 12), done: roster >= 12 },
    { id: "major", span: "legacy", title: "Win a major award with a client", detail: majorWins + topWins ? `${majorWins + topWins} so far.` : "Golden Globes, BAFTAs and the like.", progress: majorWins + topWins ? 100 : 0, done: majorWins + topWins > 0 },
    { id: "top", span: "legacy", title: "Win at the biggest night of the year", detail: topWins ? `${topWins} wins.` : "A top-tier award for one of yours.", progress: topWins ? 100 : 0, done: topWins > 0 },
    { id: "director", span: "legacy", title: "Have a client win a directing award", detail: directorWins ? `${directorWins} so far.` : "Directors Guild, Emmys, BAFTA TV.", progress: directorWins ? 100 : 0, done: directorWins > 0 },
    { id: "icon", span: "legacy", title: "Sign an Icon", detail: icons ? `${icons} on the roster.` : "An Icon will only sign with reputation 40 or more.", progress: icons ? 100 : pct(rep, 40), done: icons > 0 },
    { id: "worth", span: "legacy", title: `Be worth ${money(worthTarget)}`, detail: `${money(worth)} now.`, progress: pct(worth, worthTarget), done: false },
  ];
  return goals;
}

function money(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? "-" : "";
  if (abs >= 1e9) return `${sign}$${(abs / 1e9).toFixed(abs >= 1e10 ? 0 : 1)}B`;
  if (abs >= 1e6) return `${sign}$${(abs / 1e6).toFixed(abs >= 1e7 ? 0 : 1)}M`;
  if (abs >= 1e3) return `${sign}$${Math.round(abs / 1e3)}K`;
  return `${sign}$${Math.round(abs)}`;
}
