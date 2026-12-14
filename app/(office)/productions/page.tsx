"use client";

import Link from "next/link";
import { redirect } from "next/navigation";
import { sequelAction } from "@/lib/local/actions";
import { Panel, PageHeader, Pill, buttonClass } from "@/components/ui";
import { LEVELS, levelNeed, levelOpen, ownSeries, sequelBlock, studioRecord, takings, tierLabel, tierLock } from "@/engine";
import type { BudgetTier, GameState, Production } from "@/engine/types";
import { money } from "@/lib/format";
import { useQuery, useActive } from "@/lib/local/provider";

const TIERS: BudgetTier[] = ["micro-indie", "indie", "mid", "studio", "tentpole"];

function titleOf(state: GameState, production: Production): string {
  const project = state.projects.find((row) => row.id === production.projectId);
  return project?.title ?? (production.conceptIndex == null ? `New ${production.genre.toLowerCase()} film` : production.concepts[production.conceptIndex]!.title);
}

function nextStep(state: GameState, production: Production): string {
  if (production.stage === "development") return "Pick one of the three scripts";
  if (production.stage === "packaging") {
    if (!production.directorId) return "Attach a director";
    if (!production.cast.some((member) => member.role === "Lead" || member.role === "Co-lead")) return "Cast your lead";
    return "Check the forecast and greenlight it";
  }
  const project = state.projects.find((row) => row.id === production.projectId);
  if (!project) return "Waiting";
  return project.ended ? "Out now" : `Opens ${project.release.year}, being made`;
}

export default function ProductionsPage() {
  const query = useQuery() as { notice?: string; error?: string };
  const active = useActive();
  if (!active) redirect("/");
  const state = active.state;
  const all = state.productions ?? [];
  const working = all.filter((row) => row.stage === "development" || row.stage === "packaging" || row.stage === "financed");
  const released = all.filter((row) => row.stage === "released");
  const record = studioRecord(state);
  const level = LEVELS.reduce((best, row, index) => (levelOpen(state, row, record) ? index : best), 0);
  const next = LEVELS[level + 1];
  const series = [...new Set(released.map((row) => {
    const project = state.projects.find((item) => item.id === row.projectId);
    return project ? project.franchiseId ?? project.id : row.id;
  }))].map((id) => ({ id, films: ownSeries(state, id) })).filter((row) => row.films.length);

  return (
    <main>
      <PageHeader title="Your studio" lede="Make your own films. Hits unlock bigger budgets, and any film you released can become a franchise.">
        <Link href="/productions/new" className={buttonClass()}>Start a new film</Link>
      </PageHeader>
      {query.notice ? <p className="mb-3 bg-wash px-3 py-2 text-sm">{query.notice}</p> : null}
      {query.error ? <p className="mb-3 bg-alert px-3 py-2 text-sm">{query.error}</p> : null}

      <Panel>
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <div><dt className="text-[12.5px] font-semibold text-muted">Studio level</dt><dd className="text-2xl font-black text-ink">{LEVELS[level]!.name}</dd></div>
          <div><dt className="text-[12.5px] font-semibold text-muted">Earned from your films</dt><dd className="text-2xl font-black tabular-nums text-ink">{money(record.earned)}</dd></div>
          <div><dt className="text-[12.5px] font-semibold text-muted">Box office</dt><dd className="text-2xl font-black tabular-nums text-ink">{money(record.boxOffice)}</dd></div>
          <div><dt className="text-[12.5px] font-semibold text-muted">Films released, hits</dt><dd className="text-2xl font-black tabular-nums text-ink">{record.released}, {record.hits}</dd></div>
        </dl>
        <ol className="mt-4 grid gap-2 sm:grid-cols-4">
          {LEVELS.map((row) => {
            const open = levelOpen(state, row, record);
            return (
              <li key={row.name} className={`rounded-[10px] px-3 py-2.5 ${open ? "bg-wash" : "border border-line"}`}>
                <p className="font-bold">{row.films}</p>
                <p className="mt-1">{open ? <Pill tone="good">Open to you</Pill> : <span className="text-[13px] text-muted">Needs {levelNeed(row)}</span>}</p>
              </li>
            );
          })}
        </ol>
      </Panel>
      <h2 className="mb-3 mt-8 text-lg font-bold tracking-tight text-ink">In the works</h2>
      {working.length === 0 ? <p className="mt-3 text-sm text-muted">Nothing being made. Start a new film, or make a sequel to one below.</p> : (
        <ul className="space-y-3">
          {working.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-line bg-white p-4">
              <div>
                <Link href={`/productions/${row.id}`} className="text-base font-bold text-ink hover:text-accent">{titleOf(state, row)}</Link>
                <p className="text-sm text-muted">{tierLabel(row.tier)} {row.genre.toLowerCase()}{row.sequelNumber ? `, film ${row.sequelNumber} of a series` : ""}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {row.stage === "financed" && !sequelBlock(state, row) ? <Link href={`/productions/${row.id}`} className={buttonClass("secondary")}>Plan a sequel</Link> : null}
                <Link href={`/productions/${row.id}`} className={buttonClass("secondary")}>{nextStep(state, row)}</Link>
              </div>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mb-3 mt-8 text-lg font-bold tracking-tight text-ink">Your films and franchises</h2>
      {series.length === 0 ? <p className="mt-3 text-sm text-muted">Nothing released yet.</p> : null}
      {series.map(({ id, films }) => {
        const out = films.filter((row) => row.production.stage === "released");
        const latest = out[out.length - 1];
        if (!latest) return null;
        const earned = out.reduce((sum, row) => sum + (row.production.settlement?.net ?? 0) + (row.production.merch ?? 0), 0);
        const block = sequelBlock(state, latest.production);
        return (
          <section key={id} className="mt-4 overflow-hidden rounded-[14px] border border-line bg-white">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-wash px-4 py-3">
              <div>
                <h3 className="text-base font-bold">{films[0]!.project.title}{films.length > 1 ? " franchise" : ""}</h3>
                <p className="text-sm text-muted">{out.length} film{out.length === 1 ? "" : "s"}, {money(out.reduce((sum, row) => sum + takings(row.project, state.date).total, 0))} box office, {earned >= 0 ? "made" : "lost"} {money(Math.abs(earned))}</p>
              </div>
              {block ? <p className="text-sm text-muted">{block}</p> : (
                <form action={sequelAction} className="flex flex-wrap items-center gap-2 text-sm">
                  <input type="hidden" name="id" value={latest.production.id} />
                  <select name="tier" aria-label="Sequel budget" defaultValue={latest.production.tier} className="border border-line bg-white px-2 py-2">
                    {TIERS.filter((tier) => tier === latest.production.tier || !tierLock(state, tier)).map((tier) => <option key={tier} value={tier}>{tierLabel(tier)} budget</option>)}
                  </select>
                  <button className={buttonClass()}>Make the next one</button>
                </form>
              )}
            </div>
            <ul className="divide-y divide-line text-sm">
              {films.map((row) => (
                <li key={row.production.id} className="flex flex-wrap justify-between gap-2 px-4 py-2">
                  <Link href={`/productions/${row.production.id}`} className="font-semibold hover:text-accent">{row.project.title}</Link>
                  <span className="tabular-nums text-muted">
                    {row.production.stage === "released"
                      ? `${row.production.distribution === "sale" ? "Sold" : `${row.project.profitLabel}, ${money(takings(row.project, state.date).total)}`}, ${(row.production.settlement?.net ?? 0) + (row.production.merch ?? 0) >= 0 ? "made" : "lost"} ${money(Math.abs((row.production.settlement?.net ?? 0) + (row.production.merch ?? 0)))}`
                      : "Being made"}
                  </span>
                </li>
              ))}
            </ul>
          </section>
        );
      })}
    </main>
  );
}
