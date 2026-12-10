import Link from "next/link";
import { redirect } from "next/navigation";
import { sequelAction } from "@/lib/actions";
import { PageHeader, buttonClass } from "@/components/ui";
import { LEVELS, levelNeed, levelOpen, ownSeries, sequelBlock, studioRecord, takings, tierLabel, tierLock } from "@/engine";
import type { BudgetTier, GameState, Production } from "@/engine/types";
import { money } from "@/lib/format";
import { readSlot } from "@/lib/game";

export const dynamic = "force-dynamic";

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

export default async function ProductionsPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const active = await readSlot();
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

      <section className="bg-brand text-white">
        <dl className="grid grid-cols-2 gap-4 p-5 sm:grid-cols-4">
          <div><dt className="text-sm text-white/75">Studio level</dt><dd className="text-2xl font-black">{LEVELS[level]!.name}</dd></div>
          <div><dt className="text-sm text-white/75">Earned from your films</dt><dd className="text-2xl font-black tabular-nums">{money(record.earned)}</dd></div>
          <div><dt className="text-sm text-white/75">Box office</dt><dd className="text-2xl font-black tabular-nums">{money(record.boxOffice)}</dd></div>
          <div><dt className="text-sm text-white/75">Films released, hits</dt><dd className="text-2xl font-black tabular-nums">{record.released}, {record.hits}</dd></div>
        </dl>
        <ol className="grid gap-px border-t-4 border-pop bg-brand-dark sm:grid-cols-4">
          {LEVELS.map((row) => {
            const open = levelOpen(state, row, record);
            return (
              <li key={row.name} className={`px-4 py-3 ${open ? "bg-brand" : "bg-brand-dark"}`}>
                <p className="font-black">{row.films}</p>
                <p className="text-sm text-white/80">{open ? "Open to you" : `Needs ${levelNeed(row)}`}</p>
              </li>
            );
          })}
        </ol>
      </section>
      {next ? <p className="mt-2 text-sm text-muted">Next: {next.films.toLowerCase()}, with {levelNeed(next)}.</p> : null}

      <h2 className="mt-8 border-b-2 border-brand pb-1 text-xl font-black tracking-tight">In the works</h2>
      {working.length === 0 ? <p className="mt-3 text-sm text-muted">Nothing being made. Start a new film, or make a sequel to one below.</p> : (
        <ul className="divide-y divide-line">
          {working.map((row) => (
            <li key={row.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <div>
                <Link href={`/productions/${row.id}`} className="text-lg font-black hover:text-accent">{titleOf(state, row)}</Link>
                <p className="text-sm text-muted">{tierLabel(row.tier)} {row.genre.toLowerCase()}{row.sequelNumber ? `, film ${row.sequelNumber} of a series` : ""}</p>
              </div>
              <Link href={`/productions/${row.id}`} className={buttonClass("secondary")}>{nextStep(state, row)}</Link>
            </li>
          ))}
        </ul>
      )}

      <h2 className="mt-8 border-b-2 border-brand pb-1 text-xl font-black tracking-tight">Your films and franchises</h2>
      {series.length === 0 ? <p className="mt-3 text-sm text-muted">Nothing released yet.</p> : null}
      {series.map(({ id, films }) => {
        const out = films.filter((row) => row.production.stage === "released");
        const latest = out[out.length - 1];
        if (!latest) return null;
        const earned = out.reduce((sum, row) => sum + (row.production.settlement?.net ?? 0) + (row.production.merch ?? 0), 0);
        const block = sequelBlock(state, latest.production);
        return (
          <section key={id} className="mt-4 border border-line">
            <div className="flex flex-wrap items-center justify-between gap-3 bg-wash px-4 py-3">
              <div>
                <h3 className="text-lg font-black">{films[0]!.project.title}{films.length > 1 ? " franchise" : ""}</h3>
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
