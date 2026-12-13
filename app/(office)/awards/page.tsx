"use client";

import Link from "next/link";
import { redirect } from "next/navigation";
import { campaignAction } from "@/lib/local/actions";
import { Card, PageHeader, buttonClass } from "@/components/ui";
import { CEREMONIES } from "@/engine/constants";
import { formatDate } from "@/engine";
import { AWARD_SHOWS, agencyTallies, awardYears, yoursChecker } from "@/lib/awards";
import { money } from "@/lib/format";
import { useQuery, useActive } from "@/lib/local/provider";

/** Film and television are judged apart. Results saved before that carry no tag, so the name decides. */
const mediumOf = (award: { medium?: "film" | "tv"; category: string }): "film" | "tv" => award.medium ?? (/TV|Series|Comedy Lead|Drama Lead/.test(award.category) ? "tv" : "film");

const plural = (count: number, word: string) => `${count} ${word}${count === 1 ? "" : "s"}`;

export default function AwardsPage() {
  const active = useActive();
  if (!active) redirect("/");
  const query = useQuery() as { show?: string; year?: string; mine?: string; kind?: string };
  const state = active.state;
  const show = AWARD_SHOWS.find((row) => row.id === query.show);
  const onlyMine = query.mine === "1";
  const kind = query.kind === "film" || query.kind === "tv" || query.kind === "directing" ? query.kind : "";
  const { total, shows, names } = agencyTallies(state, show?.id);
  const yours = yoursChecker(state);

  const years = awardYears(state.awards, show?.id);
  const year = years.includes(Number(query.year)) ? Number(query.year) : years[0];
  const results = state.awards.filter(
    (award) => award.year === year && (!show || award.ceremonyId === show.id) && (!onlyMine || award.nominees.some(yours)) && (!kind || (kind === "directing" ? /Direct/.test(award.category) : mediumOf(award) === kind)),
  );
  const nights = [...new Set(results.map((award) => award.ceremonyId))].map((id) => ({
    id,
    name: AWARD_SHOWS.find((row) => row.id === id)?.name ?? results.find((award) => award.ceremonyId === id)!.ceremony,
    awards: results.filter((award) => award.ceremonyId === id),
  }));

  const link = (next: { show?: string; year?: number; mine?: boolean; kind?: string }) => {
    const params = new URLSearchParams();
    const wantShow = "show" in next ? next.show : show?.id;
    const wantYear = "year" in next ? next.year : year;
    const wantMine = "mine" in next ? next.mine : onlyMine;
    if (wantShow) params.set("show", wantShow);
    if (wantYear) params.set("year", String(wantYear));
    if (wantMine) params.set("mine", "1");
    const wantKind = "kind" in next ? next.kind : kind;
    if (wantKind) params.set("kind", wantKind);
    const text = params.toString();
    return text ? `/awards?${text}` : "/awards";
  };
  const chip = (on: boolean) => `border-2 px-3 py-1.5 text-sm font-semibold ${on ? "border-brand bg-brand text-white" : "border-line hover:border-brand"}`;

  const upcoming = CEREMONIES.filter((c) => c.kind !== "razzie").map((ceremony) => {
    const when = ceremony.week >= state.date.week ? state.date.year : state.date.year + 1;
    return { ...ceremony, year: when, when: formatDate({ year: when, week: ceremony.week }) };
  }).sort((a, b) => a.year - b.year || a.week - b.week);
  const films = state.projects.filter((project) => project.playerInvolved && project.kind === "film" && project.ended && project.release.year >= state.date.year - 1);

  return (
    <main>
      <PageHeader title="Awards" lede="What your clients and their films have been up for, and what they took home." />

      <nav aria-label="Award show" className="flex flex-wrap gap-2">
        <Link href={link({ show: undefined, year: undefined })} className={chip(!show)} aria-current={!show ? "page" : undefined}>All shows</Link>
        {AWARD_SHOWS.map((row) => (
          <Link key={row.id} href={link({ show: row.id, year: undefined })} className={chip(show?.id === row.id)} aria-current={show?.id === row.id ? "page" : undefined}>{row.name}</Link>
        ))}
      </nav>

      <nav aria-label="Kind of award" className="mt-3 flex flex-wrap gap-2">
        {([["", "Film and TV"], ["film", "Film"], ["tv", "TV"], ["directing", "Directing"]] as const).map(([value, label]) => (
          <Link key={value} href={link({ kind: value })} className={chip(kind === value)} aria-current={kind === value ? "page" : undefined}>{label}</Link>
        ))}
      </nav>

      <section className="mt-4 bg-brand text-white">
        <div className="p-5">
          <h2 className="text-sm text-white/80">{show ? `Your agency at the ${show.name}` : "Your agency, all shows"}</h2>
          <p className="mt-1 flex flex-wrap items-baseline gap-x-8 gap-y-1">
            <span><span className="text-5xl font-black tabular-nums">{total.nominations}</span> {total.nominations === 1 ? "nomination" : "nominations"}</span>
            <span><span className="text-5xl font-black tabular-nums">{total.wins}</span> {total.wins === 1 ? "win" : "wins"}</span>
          </p>
        </div>
        <ul className="grid grid-cols-2 gap-px border-t-4 border-pop bg-brand-dark sm:grid-cols-4">
          {shows.map((row) => (
            <li key={row.id} className="bg-brand">
              <Link href={link({ show: row.id, year: undefined })} className={`block h-full px-4 py-2 hover:bg-brand-dark ${show?.id === row.id ? "bg-brand-dark" : ""}`}>
                <span className="block font-black">{row.name}</span>
                {row.level === "top" ? <span className="block text-xs text-white/70">Top prize</span> : null}
                <span className="block text-sm tabular-nums text-white/80">{plural(row.nominations, "nomination")}, {plural(row.wins, "win")}</span>
              </Link>
            </li>
          ))}
          <li className="bg-brand px-4 py-2 text-xs text-white/70">Razzies are left out of the all-shows total.</li>
        </ul>
      </section>

      {state.nominations?.length ? (
        <section className="mt-6">
          <h2 className="border-b-2 border-brand pb-2 text-xl font-black tracking-tight">Nominations out now</h2>
          {state.nominations.map((round) => (
            <details key={round.ceremonyId} className="border-b border-line py-2" open={round.categories.some((c) => c.nominees.some(yours))}>
              <summary className="cursor-pointer font-semibold">
                {round.name} {round.year}
                <span className="ml-2 text-sm font-normal text-muted">{plural(round.categories.reduce((n, c) => n + c.nominees.filter(yours).length, 0), "nomination")} for you</span>
              </summary>
              <div className="mt-2 grid gap-3 sm:grid-cols-3">
                {round.categories.map((category) => (
                  <div key={category.category} className="border border-line">
                    <h3 className="bg-wash px-3 py-1.5 text-sm font-semibold">{category.category}</h3>
                    <ul className="divide-y divide-line text-sm">
                      {category.nominees.map((nominee) => (
                        <li key={`${nominee.name}${nominee.title}`} className={`border-l-4 px-3 py-1.5 ${yours(nominee) ? "border-pop bg-alert" : "border-transparent"}`}>
                          {nominee.name}
                          {nominee.title !== nominee.name ? <span className="block text-xs text-muted">{nominee.title}</span> : null}
                        </li>
                      ))}
                    </ul>
                  </div>
                ))}
              </div>
            </details>
          ))}
        </section>
      ) : null}

      <div className="mt-6 grid gap-6 lg:grid-cols-[2fr_1fr]">
        <section>
          <div className="flex flex-wrap items-center justify-between gap-3 border-b-2 border-brand pb-2">
            <h2 className="text-xl font-black tracking-tight">Results</h2>
            {years.length ? (
              <div className="flex flex-wrap gap-2">
                {years.slice(0, 12).map((row) => (
                  <Link key={row} href={link({ year: row })} className={chip(row === year)} aria-current={row === year ? "page" : undefined}>{row}</Link>
                ))}
                <Link href={link({ mine: !onlyMine })} className={chip(onlyMine)}>{onlyMine ? "Showing yours only" : "Show only yours"}</Link>
              </div>
            ) : null}
          </div>
          {nights.map((night) => (
            <div key={night.id} className="mt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-lg font-black">{night.name} {year}</h3>
                <Link href={`/awards/night?c=${night.id}&y=${year}`} className={buttonClass("secondary")}>Watch the ceremony</Link>
              </div>
              {(["film", "tv"] as const).map((medium) => {
                const group = night.awards.filter((award) => mediumOf(award) === medium);
                if (group.length === 0) return null;
                const both = new Set(night.awards.map(mediumOf)).size > 1;
                return (
                  <div key={medium} className="mt-2">
                    {both ? <h4 className="mb-1 mt-3 text-sm font-black uppercase tracking-widest text-brand-dark">{medium === "film" ? "Film" : "Television"}</h4> : null}
                    <div className="grid gap-3 sm:grid-cols-2">
                      {group.map((award) => (
                        <div key={award.id} className="border border-line">
                          <h4 className="bg-wash px-3 py-1.5 text-sm font-semibold">{award.category}</h4>
                          <ul className="divide-y divide-line text-sm">
                            {award.nominees.map((nominee, index) => {
                              const won = index === award.winnerIndex;
                              const mine = yours(nominee);
                              return (
                                <li key={`${nominee.projectId}${nominee.name}`} className={`px-3 py-1.5 ${won ? "bg-alert" : ""} ${mine ? "border-l-4 border-pop" : "border-l-4 border-transparent"}`}>
                                  <span className={won ? "font-black" : ""}>
                                    {nominee.personId ? <Link href={`/actors/${nominee.personId}`} className="hover:text-accent">{nominee.name}</Link> : nominee.projectId ? <Link href={`/projects/${nominee.projectId}`} className="hover:text-accent">{nominee.name}</Link> : nominee.name}
                                  </span>
                                  {won ? <span className="ml-2 text-xs font-black text-accent">Winner</span> : null}
                                  {mine ? <span className="sr-only"> (yours)</span> : null}
                                  {nominee.title === nominee.name ? null : nominee.projectId ? <Link href={`/projects/${nominee.projectId}`} className="block text-xs text-muted hover:text-accent">{nominee.title}</Link> : <span className="block text-xs text-muted">{nominee.title}</span>}
                                </li>
                              );
                            })}
                          </ul>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
          {nights.length === 0 ? (
            <p className="mt-3 text-sm text-muted">
              {state.awards.length === 0 ? "The first ceremony has not happened in this save yet. January is busy." : onlyMine ? "Nothing of yours was nominated here." : "No results for this show yet."}
            </p>
          ) : null}
        </section>

        <aside>
          <Card>
            <h2 className="text-xl font-black tracking-tight">Your nominees</h2>
            {names.length === 0 ? <p className="mt-2 text-sm text-muted">No nominations yet.</p> : (
              <table className="mt-2 w-full text-sm">
                <thead>
                  <tr className="text-left text-muted"><th className="font-medium">Name or film</th><th className="text-right font-medium">Noms</th><th className="text-right font-medium">Wins</th></tr>
                </thead>
                <tbody>
                  {names.slice(0, 15).map((row) => (
                    <tr key={row.personId ?? row.name} className="border-t border-line">
                      <td className="py-1">{row.personId ? <Link href={`/actors/${row.personId}`} className="hover:text-accent">{row.name}</Link> : row.name}</td>
                      <td className="text-right tabular-nums">{row.nominations}</td>
                      <td className="text-right font-black tabular-nums">{row.wins}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Card>
          <Card>
            <h2 className="text-xl font-black tracking-tight">Coming up</h2>
            <ul className="mt-2 space-y-1 text-sm">
              {upcoming.map((ceremony) => (
                <li key={`${ceremony.id}${ceremony.year}`} className="flex justify-between gap-3">
                  <span>{ceremony.name}</span>
                  <span className="shrink-0 text-muted">{ceremony.when}</span>
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <h2 className="text-xl font-black tracking-tight">Campaign a film</h2>
            {films.length === 0 ? <p className="mt-2 text-sm text-muted">You need a released film first.</p> : films.map((project) => (
              <form key={project.id} action={campaignAction} className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                <input type="hidden" name="projectId" value={project.id} />
                <Link href={`/projects/${project.id}`} className="w-full font-medium hover:text-accent">{project.title}</Link>
                <span className="text-muted">{money(project.fycSpend)} in</span>
                <select name="amount" className="border border-line px-2 py-1" aria-label={`Campaign spend for ${project.title}`}>
                  <option value={100000}>$100K</option>
                  <option value={250000}>$250K</option>
                  <option value={500000}>$500K</option>
                </select>
                <button className={buttonClass("secondary")}>Fund</button>
              </form>
            ))}
          </Card>
        </aside>
      </div>
    </main>
  );
}
