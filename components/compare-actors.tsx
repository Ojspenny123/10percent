import Link from "next/link";
import type { Client } from "@/engine/types";

type Row = {
  id: number;
  name: string;
  fame: string;
  age: number | null;
  nationality: string | null;
  genres: string[];
  film: number;
  tv: number;
  stats: Client["stats"];
  need: number;
  removeHref: string;
};

/** Two or three actors, line by line, with the best number in each row picked out. */
export function CompareActors({ rows, clearHref }: { rows: Row[]; clearHref: string }) {
  if (rows.length === 0) return null;
  const numbers: [string, (row: Row) => number][] = [
    ["Talent", (row) => row.stats.talent],
    ["Range", (row) => row.stats.range],
    ["Star power", (row) => row.stats.starPower],
    ["Film star power", (row) => row.film],
    ["TV star power", (row) => row.tv],
    ["Marketability", (row) => row.stats.marketability],
    ["Reputation", (row) => row.stats.reputation],
    ["Buzz", (row) => row.stats.buzz],
  ];
  const words: [string, (row: Row) => string][] = [
    ["Fame", (row) => row.fame],
    ["Age", (row) => String(row.age ?? "?")],
    ["From", (row) => row.nationality ?? "Unknown"],
    ["Genres", (row) => row.genres.join(", ")],
    ["Agency reputation needed", (row) => String(row.need)],
  ];
  return (
    <section aria-label="Comparison" className="mb-6 rounded-[14px] border border-line bg-white p-4">
      <div className="mb-2 flex items-center justify-between gap-3">
        <h2 className="text-xl font-black tracking-tight">{rows.length === 1 ? "Pick one or two more to compare" : "Side by side"}</h2>
        <Link href={clearHref} className="text-sm underline" scroll={false}>Clear</Link>
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead>
            <tr className="border-b-2 border-brand align-bottom">
              <th />
              {rows.map((row) => (
                <th key={row.id} className="min-w-28 px-2 py-1">
                  <Link href={`/actors/${row.id}`} className="font-black hover:text-accent">{row.name}</Link>
                  <Link href={row.removeHref} className="block text-xs font-normal underline" scroll={false}>Remove</Link>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {words.map(([label, value]) => (
              <tr key={label} className="border-b border-line">
                <th className="py-1 font-normal text-muted">{label}</th>
                {rows.map((row) => <td key={row.id} className="px-2">{value(row)}</td>)}
              </tr>
            ))}
            {numbers.map(([label, value]) => {
              const best = Math.max(...rows.map(value));
              return (
                <tr key={label} className="border-b border-line tabular-nums">
                  <th className="py-1 font-normal text-muted">{label}</th>
                  {rows.map((row) => <td key={row.id} className={`px-2 ${rows.length > 1 && value(row) === best ? "font-black text-good" : ""}`}>{value(row)}</td>)}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </section>
  );
}
