import Link from "next/link";
import { formatDate, money } from "@/lib/format";
import type { Recap } from "@/engine/types";

/** One tap to see what the last advance did to money, releases and moods. */
export function WeeklySummary({ recap }: { recap: Recap }) {
  const sign = recap.money > 0 ? "+" : recap.money < 0 ? "−" : "";
  return (
    <details className="rounded-[14px] border border-line bg-white">
      <summary className="flex cursor-pointer flex-wrap items-center justify-between gap-2 px-4 py-3 font-black">
        <span>Summary since {formatDate(recap.from)}</span>
        <span className={`tabular-nums ${recap.money < 0 ? "text-accent" : "text-good"}`}>{sign}{money(Math.abs(recap.money))}</span>
      </summary>
      <div className="space-y-3 border-t border-line px-4 py-3 text-sm">
        <p>{recap.newOffers === 0 ? "No new offers." : `${recap.newOffers} new ${recap.newOffers === 1 ? "offer" : "offers"} to answer.`}</p>
        <div>
          <p className="font-semibold">Results</p>
          {recap.releases.length === 0 ? <p className="text-muted">None of your films came out.</p> : null}
          <ul>
            {recap.releases.map((row) => (
              <li key={row.projectId}>
                <Link href={`/projects/${row.projectId}`} className="underline">{row.title}</Link>: opened to {money(row.gross)}, on course to be a {row.result}
              </li>
            ))}
          </ul>
        </div>
        <p><Link href="/history" className="underline">Decision history</Link>: what you chose and what was luck.</p>
        <div>
          <p className="font-semibold">Mood changes</p>
          {recap.moods.length === 0 ? <p className="text-muted">Everyone feels the same.</p> : null}
          <ul>
            {recap.moods.map((row) => (
              <li key={row.personId}>
                <Link href={`/actors/${row.personId}`} className="underline">{row.name}</Link>: {row.from} to {row.to}
              </li>
            ))}
          </ul>
        </div>
      </div>
    </details>
  );
}
