import Link from "next/link";
import { money } from "@/lib/format";
import type { GameState } from "@/engine/types";

/** What each year made, and what each client brought in. */
export function ProfitTables({ state }: { state: GameState }) {
  const books = state.books ?? { years: {}, clients: {} };
  const years = Object.keys(books.years).map(Number).sort((a, b) => b - a).slice(0, 5);
  const total = (row: Record<number, number>) => Object.values(row).reduce((sum, value) => sum + value, 0);
  const clients = Object.entries(books.clients)
    .map(([id, row]) => ({ id: Number(id), name: state.clients.find((client) => client.personId === Number(id))?.name ?? "Former client", row, all: total(row) }))
    .sort((a, b) => b.all - a.all);
  if (years.length === 0) return null;
  return (
    <>
      <h2 className="mb-3 mt-8 text-2xl font-black tracking-tight">Profit by year</h2>
      <div className="overflow-x-auto bg-white">
        <table className="w-full text-left text-sm tabular-nums">
          <thead><tr className="border-b-2 border-brand"><th className="px-3 py-2">Year</th><th>Money in</th><th>Costs</th><th>Profit</th></tr></thead>
          <tbody>
            {years.map((year) => {
              const row = books.years[year]!;
              return (
                <tr key={year} className="border-b border-line">
                  <th className="px-3 py-2">{year}</th>
                  <td>{money(row.income)}</td>
                  <td>{money(row.costs)}</td>
                  <td className={`font-semibold ${row.income < row.costs ? "text-accent" : "text-good"}`}>{row.income < row.costs ? "−" : ""}{money(Math.abs(row.income - row.costs))}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <h2 className="mb-3 mt-8 text-2xl font-black tracking-tight">Profit by client</h2>
      <div className="overflow-x-auto bg-white">
        <table className="w-full text-left text-sm tabular-nums">
          <thead>
            <tr className="border-b-2 border-brand">
              <th className="px-3 py-2">Client</th>
              {years.map((year) => <th key={year}>{year}</th>)}
              <th>All time</th>
            </tr>
          </thead>
          <tbody>
            {clients.map((client) => (
              <tr key={client.id} className="border-b border-line">
                <th className="px-3 py-2 font-semibold"><Link href={`/actors/${client.id}`} className="hover:text-accent">{client.name}</Link></th>
                {years.map((year) => <td key={year}>{client.row[year] ? money(client.row[year]!) : "–"}</td>)}
                <td className="font-semibold">{money(client.all)}</td>
              </tr>
            ))}
            {clients.length === 0 ? <tr><td className="px-3 py-2 text-muted" colSpan={years.length + 2}>No client has earned you anything yet.</td></tr> : null}
          </tbody>
        </table>
      </div>
    </>
  );
}
