import { absWeek } from "@/engine/schedule";
import type { GameState, LedgerBucket, LedgerEntry } from "@/engine/types";

export type Range = "4w" | "year" | "12m";
export type PnlLine = { label: string; amount: number };
export type Pnl = { income: PnlLine[]; costs: PnlLine[]; totalIn: number; totalOut: number; profit: number };

const INCOME: [LedgerBucket[], string][] = [
  [["film"], "Film commissions"],
  [["backend", "bonus"], "Backend and bonuses"],
  [["series", "pilot"], "Series and pilot commissions"],
  [["production"], "Own productions and backed projects"],
];

const COSTS: [LedgerBucket[], string][] = [
  [["overhead"], "Office, staff and rent"],
  [["production"], "Own productions and backing"],
];

const counts = (entry: LedgerEntry) => entry.amount !== 0 && entry.label !== "Opening cash";

/** Money in, money out and what is left, for a stretch of time. */
export function profitAndLoss(state: GameState, range: Range): Pnl {
  const now = absWeek(state.date);
  const from = range === "4w" ? now - 4 : range === "12m" ? now - 52 : absWeek({ year: state.date.year, week: 1 }) - 1;
  const entries = state.ledger.filter((entry) => counts(entry) && absWeek(entry.date) > from);
  const pick = (rows: [LedgerBucket[], string][], sign: 1 | -1, rest: string): PnlLine[] => {
    const used = new Set<LedgerEntry>();
    const lines = rows.map(([buckets, label]) => {
      const part = entries.filter((entry) => Math.sign(entry.amount) === sign && buckets.includes(entry.bucket ?? "other"));
      part.forEach((entry) => used.add(entry));
      return { label, amount: Math.abs(part.reduce((sum, entry) => sum + entry.amount, 0)) };
    });
    const other = entries.filter((entry) => Math.sign(entry.amount) === sign && !used.has(entry));
    lines.push({ label: rest, amount: Math.abs(other.reduce((sum, entry) => sum + entry.amount, 0)) });
    return lines.filter((line) => line.amount > 0);
  };
  const income = pick(INCOME, 1, "Other money in");
  const costs = pick(COSTS, -1, "Other costs");
  const totalIn = income.reduce((sum, line) => sum + line.amount, 0);
  const totalOut = costs.reduce((sum, line) => sum + line.amount, 0);
  return { income, costs, totalIn, totalOut, profit: totalIn - totalOut };
}

/** Twelve four-week periods of money in and out, oldest first. */
export function monthly(state: GameState): { label: string; inn: number; out: number }[] {
  const now = absWeek(state.date);
  return Array.from({ length: 12 }, (_, i) => {
    const end = now - (11 - i) * 4;
    const rows = state.ledger.filter((entry) => counts(entry) && absWeek(entry.date) > end - 4 && absWeek(entry.date) <= end);
    return {
      label: `${i}`,
      inn: rows.filter((entry) => entry.amount > 0).reduce((sum, entry) => sum + entry.amount, 0),
      out: -rows.filter((entry) => entry.amount < 0).reduce((sum, entry) => sum + entry.amount, 0),
    };
  });
}
