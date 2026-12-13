"use client";

import Link from "next/link";
import { redirect } from "next/navigation";
import { Panel, PageHeader, Pill, buttonClass } from "@/components/ui";
import { WRITER_CAP, ensureWriters, formatDate, writerNeeds, writerRate } from "@/engine";
import { money } from "@/lib/format";
import { signWriterAction } from "@/lib/local/actions";
import { useActive, useQuery } from "@/lib/local/provider";

export default function WritersPage() {
  const active = useActive();
  const query = useQuery() as { notice?: string; error?: string; q?: string };
  if (!active) redirect("/");
  const { state } = active;
  const pool = ensureWriters(structuredClone(state));
  const mine = pool.filter((writer) => writer.agency === "player").sort((a, b) => b.craft - a.craft);
  const q = (query.q ?? "").toLowerCase();
  const free = pool.filter((writer) => writer.agency !== "player" && (!q || writer.name.toLowerCase().includes(q))).sort((a, b) => b.craft - a.craft);
  const films = (id: number) => state.projects.filter((project) => project.writerId === id && !project.cancelled).length;
  return (
    <main>
      <PageHeader title="Writers" lede="Every film has a writer. A strong one lifts the script, the reviews and the box office. Sign writers and studios will hire them, paying a fee and points on the gross." />
      {query.notice ? <p className="mb-3 rounded-[10px] bg-wash px-3 py-2 text-sm">{query.notice}</p> : null}
      {query.error ? <p className="mb-3 rounded-[10px] bg-alert px-3 py-2 text-sm">{query.error}</p> : null}
      <Panel title="Your writers" aside={<Pill tone="teal">{mine.length} of {WRITER_CAP}</Pill>}>
        {mine.length === 0 ? <p className="text-sm text-muted">No writers yet. Sign one below and studios will start calling.</p> : null}
        <ul className="text-sm">
          {mine.map((writer) => (
            <li key={writer.id} className="grid gap-x-4 gap-y-1 border-t border-line py-3 first:border-t-0 sm:grid-cols-[1.4fr_repeat(4,1fr)]">
              <Link href={`/writers/${writer.id}`} className="font-semibold hover:text-accent">{writer.name}</Link>
              <span><span className="block text-xs text-muted">Craft</span>{writer.craft}</span>
              <span><span className="block text-xs text-muted">Pull</span>{writer.pull}</span>
              <span><span className="block text-xs text-muted">Credits</span>{writer.credits.length}{films(writer.id) > writer.credits.length ? `, ${films(writer.id) - writer.credits.length} coming` : ""}</span>
              <span><span className="block text-xs text-muted">Contract</span>{writer.contract ? `${writer.contract.commission}% to ${formatDate({ year: writer.contract.start.year + writer.contract.termYears, week: writer.contract.start.week })}` : "—"}</span>
            </li>
          ))}
        </ul>
      </Panel>
      <Panel className="mt-4" title="Writers to sign" aside={<form action="/writers"><input name="q" defaultValue={query.q ?? ""} placeholder="Search" aria-label="Search writers" className="w-40 px-2 py-1 text-sm" /></form>}>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-muted"><tr><th className="py-1.5">Name</th><th>Craft</th><th>Pull</th><th>Genres</th><th>Credits</th><th>Studio fee, mid film</th><th>Needs rep</th><th></th></tr></thead>
            <tbody className="tabular-nums">
              {free.slice(0, 40).map((writer) => {
                const need = writerNeeds(writer);
                const can = state.agency.reputation >= need;
                return (
                  <tr key={writer.id} className="border-t border-line">
                    <td className="py-2"><Link href={`/writers/${writer.id}`} className="font-semibold hover:text-accent">{writer.name}</Link></td>
                    <td>{writer.craft}</td>
                    <td>{writer.pull}</td>
                    <td>{writer.genres.join(", ")}</td>
                    <td>{writer.credits.length}</td>
                    <td>{money(writerRate("mid", writer.craft))}</td>
                    <td>{can ? <Pill tone="good">{need}</Pill> : <Pill tone="warn">{need}</Pill>}</td>
                    <td>
                      <form action={signWriterAction}>
                        <input type="hidden" name="writerId" value={writer.id} />
                        <input type="hidden" name="commission" value="10" />
                        <input type="hidden" name="years" value="2" />
                        <button className={buttonClass("secondary")} disabled={!can}>Sign</button>
                      </form>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </main>
  );
}
