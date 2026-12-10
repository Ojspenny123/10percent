/** Running totals of money by year and by client, which outlive the trimmed ledger. */
import type { GameState, LedgerEntry } from "./types";

/** Borrowing and repaying is not income or cost. */
function isTrading(entry: { label: string }): boolean {
  return entry.label !== "Opening cash" && entry.label !== "Emergency loan" && !entry.label.endsWith(" payment");
}

export function addToBooks(state: GameState, entry: Pick<LedgerEntry, "date" | "label" | "amount">): void {
  const books = (state.books ??= { years: {}, clients: {} });
  if (!entry.amount || !isTrading(entry)) return;
  const year = (books.years[entry.date.year] ??= { income: 0, costs: 0 });
  if (entry.amount > 0) year.income += entry.amount;
  else year.costs -= entry.amount;
  const parts = new Set(entry.label.split(" · "));
  const client = state.clients.find((row) => parts.has(row.name));
  if (!client) return;
  const mine = (books.clients[client.personId] ??= {});
  mine[entry.date.year] = (mine[entry.date.year] ?? 0) + entry.amount;
}

/** Older saves start from whatever their ledger still holds. */
export function ensureBooks(state: GameState): void {
  if (state.books) return;
  state.books = { years: {}, clients: {} };
  for (const entry of state.ledger ?? []) addToBooks(state, entry);
}
