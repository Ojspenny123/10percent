import Link from "next/link";
import type { ReactNode } from "react";
import { Portrait } from "@/components/portrait";
import { useSortable } from "@/components/sortable";
import { SectionTitle } from "@/components/ui";
import { money } from "@/lib/format";
import type { Attribute, DirectedFilm, DirectorFranchise, FranchiseRecord, JobRecord } from "@/lib/profile";

export type Fact = { label: string; value: ReactNode };

/** The top of a player card: face, name, who they are, and the numbers that matter. */
export function ProfileHeader({ name, path, line, badges, figures }: { name: string; path: string | null; line: string; badges: ReactNode; figures: Fact[] }) {
  return (
    <header className="rounded-[14px] border border-line bg-white p-5">
      <div className="flex gap-4">
        <div className="aspect-[4/5] w-24 shrink-0 overflow-hidden rounded-xl bg-wash sm:w-32">
          <Portrait path={path} name={name} />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="text-2xl font-black leading-tight tracking-tight text-ink sm:text-[28px]">{name}</h1>
          <p className="mt-1 text-sm text-muted">{line}</p>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-ink">{badges}</div>
        </div>
      </div>
      <dl className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {figures.map((figure) => (
          <div key={figure.label} className="rounded-[10px] bg-wash px-3 py-2.5">
            <dt className="text-[12.5px] font-semibold text-muted">{figure.label}</dt>
            <dd className="text-xl font-black tabular-nums text-ink">{figure.value}</dd>
          </div>
        ))}
      </dl>
    </header>
  );
}

function band(value: number): string {
  if (value >= 75) return "bg-brand text-white";
  if (value >= 55) return "bg-wash text-brand";
  if (value >= 35) return "border border-line bg-white text-ink";
  return "bg-alert text-accent-dark";
}

export function Attributes({ group, rows }: { group: string; rows: Attribute[] }) {
  return (
    <section>
      <SectionTitle>{group}</SectionTitle>
      <dl className="divide-y divide-line">
        {rows.map((row) => (
          <div key={row.label} className="flex items-center justify-between gap-2 py-1.5 text-sm" title={row.why}>
            <dt>{row.label}</dt>
            <dd className="flex items-center gap-2 tabular-nums">
              {row.change ? (
                <span className={`text-xs font-semibold ${row.change > 0 ? "text-good" : "text-accent"}`}>
                  <span aria-hidden="true">{row.change > 0 ? "▲" : "▼"} {Math.abs(row.change)}</span>
                  <span className="sr-only">{row.change > 0 ? "up" : "down"} {Math.abs(row.change)}</span>
                </span>
              ) : null}
              <span className={`w-10 rounded-md text-center font-black ${band(row.value)}`}>{row.value}</span>
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

export function Facts({ title, rows, children }: { title: string; rows: Fact[]; children?: ReactNode }) {
  return (
    <section>
      <SectionTitle>{title}</SectionTitle>
      <dl className="divide-y divide-line">
        {rows.map((row) => (
          <div key={row.label} className="flex justify-between gap-3 py-1.5 text-sm">
            <dt className="text-muted">{row.label}</dt>
            <dd className="text-right font-semibold">{row.value}</dd>
          </div>
        ))}
      </dl>
      {children}
    </section>
  );
}

const compact = new Intl.NumberFormat("en-US", { notation: "compact", maximumFractionDigits: 1 });
const HEAD = "px-2 py-2 font-semibold";
const CELL = "px-2 py-2 align-top";
const STICKY = "sticky left-0 bg-white";

/** Films and television are listed apart, each with its own totals. */
export function JobsTable({ jobs, franchises = [] }: { jobs: JobRecord[]; franchises?: FranchiseRecord[] }) {
  if (jobs.length === 0 && franchises.length === 0) return <p className="py-3 text-sm text-muted">No jobs in this game yet. Accept an offer and it appears here.</p>;
  const films = jobs.filter((job) => job.type === "Film");
  const shows = jobs.filter((job) => job.type !== "Film");
  return (
    <div className="space-y-5">
      {franchises.length ? <Franchises rows={franchises} /> : null}
      <div>
        <h3 className="pt-3 text-lg font-black tracking-tight">Films</h3>
        {films.length ? <JobGroup jobs={films} tv={false} /> : <p className="py-2 text-sm text-muted">No films in this game yet.</p>}
      </div>
      <div>
        <h3 className="pt-3 text-lg font-black tracking-tight">TV shows</h3>
        {shows.length ? <JobGroup jobs={shows} tv /> : <p className="py-2 text-sm text-muted">No TV in this game yet.</p>}
      </div>
    </div>
  );
}

function Franchises({ rows }: { rows: FranchiseRecord[] }) {
  return (
    <div>
      <h3 className="pt-3 text-lg font-black tracking-tight">Franchises</h3>
      <div className="mt-2 space-y-3">
        {rows.map((row) => (
          <section key={row.id} className="rounded-[14px] border border-line bg-white p-4">
            <h4 className="font-black tracking-tight">{row.title}</h4>
            <p className="text-xs text-muted">{row.character ? `Playing ${row.character}. ` : ""}{row.gross ? `${money(row.gross)} at the box office so far.` : "No takings yet."}</p>
            <ol className="mt-2 divide-y divide-line text-sm">
              {row.films.map((film) => (
                <li key={film.projectId} className="flex flex-wrap justify-between gap-x-4 gap-y-1 py-2">
                  <span>
                    <span className="text-muted">{film.franchise!.number}. </span>
                    <Link href={`/projects/${film.projectId}`} className="font-semibold underline decoration-line hover:text-accent">{film.title}</Link>
                    <span className="block text-xs text-muted">{film.released}, {film.role.toLowerCase()} as {film.character}</span>
                  </span>
                  <span className="text-right tabular-nums">
                    <span className="font-semibold">{film.gross != null ? money(film.gross) : film.status}</span>
                    <span className="block text-xs text-muted">{film.result ?? ""}{film.result ? ", " : ""}salary {money(film.salary)}</span>
                  </span>
                </li>
              ))}
              {row.held.map((film) => (
                <li key={`held-${film.number}`} className="flex flex-wrap justify-between gap-x-4 py-2 text-muted">
                  <span>{film.number}. Dates held from {film.prep}</span>
                  <span className="tabular-nums">agreed fee {money(film.fee)}</span>
                </li>
              ))}
            </ol>
          </section>
        ))}
      </div>
    </div>
  );
}

function JobGroup({ jobs, tv }: { jobs: JobRecord[]; tv: boolean }) {
  const total = (pick: (job: JobRecord) => number | null) => jobs.reduce((sum, job) => sum + (pick(job) ?? 0), 0);
  const live = jobs.filter((job) => job.status !== "Cancelled" && job.status !== "Written out");
  const table = useSortable(jobs, { budget: (job) => job.budget, result: (job) => job.gross ?? job.viewers ?? null });
  return (
    <>
      <div className="overflow-x-auto bg-white" tabIndex={0} role="region" aria-label={tv ? "TV shows and results" : "Films and results"}>
        <table className="w-full whitespace-nowrap text-left text-xs">
          <thead className="border-b border-brand text-muted">
            <tr>
              <th className={`${HEAD} ${STICKY}`}>Title</th>
              <th className={HEAD}>Role</th>
              {tv ? (
                <>
                  <th className={HEAD}>Seasons</th>
                  <th className={`${HEAD} text-right`}>Episodes</th>
                  <th className={HEAD}>How it ended</th>
                </>
              ) : null}
              <th className={HEAD}>Genre</th>
              <th className={`${HEAD} text-right`}>Salary</th>
              <th className={`${HEAD} text-right`}>Backend</th>
              <th className={`${HEAD} text-right`}>Your cut</th>
              <th className={HEAD}>Status</th>
              {table.head("budget", "Budget", `${HEAD} text-right`)}
              {table.head("result", tv ? "Viewers" : "Box office", `${HEAD} text-right`)}
              <th className={`${HEAD} text-right`}>Critics / audience</th>
              <th className={HEAD}>Result</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-line tabular-nums">
            {table.rows.map((job) => (
              <tr key={job.projectId}>
                <th scope="row" className={`${CELL} ${STICKY} max-w-40 whitespace-normal text-sm`}>
                  <Link href={`/projects/${job.projectId}`} className="font-semibold underline decoration-line hover:text-accent">{job.title}</Link>
                  <span className="block whitespace-nowrap text-xs font-normal text-muted">{job.released}</span>
                  {job.franchise ? <span className="block text-xs font-normal text-accent">{job.franchise.title} franchise, film {job.franchise.number}</span> : null}
                </th>
                <td className={CELL}>{job.role}<span className="block text-muted">{job.character}</span></td>
                {job.run ? (
                  <>
                    <td className={CELL}>{job.run.seasons}<span className="block text-muted">show has had {job.run.showSeasons}</span></td>
                    <td className={`${CELL} text-right font-semibold`}>{job.run.episodes}<span className="block font-normal text-muted">{job.run.aired} aired</span></td>
                    <td className={`${CELL} min-w-44 max-w-56 whitespace-normal ${job.run.over ? "" : "text-good"}`}>{job.run.why}</td>
                  </>
                ) : null}
                <td className={CELL}>{job.genre}</td>
                <td className={`${CELL} text-right font-semibold`}>{money(job.salary)}</td>
                <td className={`${CELL} text-right`}>{job.points ? `${job.points} pts` : "—"}</td>
                <td className={`${CELL} text-right`}>{job.yourCut == null ? "—" : money(job.yourCut)}</td>
                <td className={CELL}>{job.status}</td>
                <td className={`${CELL} text-right`}>{money(job.budget)}</td>
                <td className={`${CELL} text-right font-semibold`}>{job.gross != null ? money(job.gross) : job.viewers != null ? `${compact.format(job.viewers)} viewers` : "—"}</td>
                <td className={`${CELL} text-right`}>{job.critics == null ? "—" : `${job.critics} / ${job.audience ?? "—"}`}</td>
                <td className={`${CELL} font-semibold`}>{job.result ?? "—"}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-2 text-xs text-muted">
        Salary {money(live.reduce((sum, job) => sum + job.salary, 0))}, your cut {money(total((job) => job.yourCut))}{tv ? "" : `, box office ${money(total((job) => job.gross))}`}. Your cut is the agreed commission on salary plus backend commission paid so far.
      </p>
    </>
  );
}

export function DirectedTable({ films }: { films: DirectedFilm[] }) {
  const table = useSortable(films, { budget: (film) => film.budget, gross: (film) => film.gross });
  if (films.length === 0) return <p className="py-3 text-sm text-muted">They have not directed anything in this game yet.</p>;
  return (
    <div className="overflow-x-auto bg-white" tabIndex={0} role="region" aria-label="Directed in this game">
      <table className="w-full whitespace-nowrap text-left text-xs">
        <thead className="border-b border-brand text-muted">
          <tr>
            <th className={`${HEAD} ${STICKY}`}>Title</th>
            <th className={HEAD}>Genre</th>
            <th className={HEAD}>Starring</th>
            {table.head("budget", "Budget", `${HEAD} text-right`)}
            {table.head("gross", "Box office", `${HEAD} text-right`)}
            <th className={`${HEAD} text-right`}>Critics</th>
            <th className={HEAD}>Result</th>
            {films.some((film) => film.deal) ? <><th className={`${HEAD} text-right`}>Their fee</th><th className={`${HEAD} text-right`}>Your cut of fee</th><th className={`${HEAD} text-right`}>Points</th><th className={`${HEAD} text-right`}>Your cut of points</th></> : null}
          </tr>
        </thead>
        <tbody className="divide-y divide-line tabular-nums">
          {table.rows.map((film) => (
            <tr key={film.projectId}>
              <th scope="row" className={`${CELL} ${STICKY} max-w-40 whitespace-normal text-sm`}>
                <Link href={`/projects/${film.projectId}`} className="font-semibold underline decoration-line hover:text-accent">{film.title}</Link>
                <span className="block whitespace-nowrap text-xs font-normal text-muted">{film.released}</span>
                {film.wrote ? <span className="mt-1 mr-1 inline-block whitespace-nowrap rounded-full bg-[#fff1cc] px-2 py-0.5 text-xs font-semibold text-[#6b4500]">Wrote it too</span> : null}
                {film.franchise ? <span className="mt-1 inline-block whitespace-nowrap rounded-full bg-wash px-2 py-0.5 text-xs font-semibold text-brand">{film.franchise.number > 1 ? `Film ${film.franchise.number} · ` : "Film 1 · "}{film.franchise.title}</span> : null}
              </th>
              <td className={CELL}>{film.genre}</td>
              <td className={CELL}>{film.stars || "—"}</td>
              <td className={`${CELL} text-right`}>{money(film.budget)}</td>
              <td className={`${CELL} text-right font-semibold`}>{film.gross == null ? "—" : money(film.gross)}</td>
              <td className={`${CELL} text-right`}>{film.critics ?? "—"}</td>
              <td className={`${CELL} font-semibold`}>{film.result ?? "—"}</td>
              {films.some((row) => row.deal) ? (film.deal ? <>
                <td className={`${CELL} text-right`}>{money(film.deal.fee)}</td>
                <td className={`${CELL} text-right`}>{money(film.deal.feeCut)}<span className="block text-muted">{film.deal.commission}%{film.deal.paid ? ", paid" : ", on shoot start"}</span></td>
                <td className={`${CELL} text-right`}>{film.deal.points}%<span className="block text-muted">{film.gross == null ? "of the gross" : money(film.deal.pointsPay)}</span></td>
                <td className={`${CELL} text-right`}>{film.gross == null ? "when it opens" : money(film.deal.pointsCut)}</td>
              </> : <td className={CELL} colSpan={4}>Not your deal</td>) : null}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function DirectorFranchises({ franchises }: { franchises: DirectorFranchise[] }) {
  if (franchises.length === 0) return null;
  return (
    <div className="mt-4 space-y-3">
      {franchises.map((franchise) => (
        <section key={franchise.id} className="rounded-[14px] border border-line bg-white p-4">
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <h3 className="text-base font-bold text-ink">{franchise.title} franchise</h3>
            <span className="text-sm text-muted">{franchise.films.length} films · {money(franchise.gross)} at the box office</span>
          </div>
          <ul className="mt-2 text-sm">
            {franchise.films.map((film) => (
              <li key={film.projectId} className="flex flex-wrap justify-between gap-x-4 border-t border-line py-1.5 first:border-t-0">
                <span><span className="text-muted">Film {film.number}</span> · <Link href={`/projects/${film.projectId}`} className="font-semibold hover:text-accent">{film.title}</Link> · {film.byThem ? "directed by them" : `directed by ${film.director}`}</span>
                <span className="tabular-nums text-muted">{film.released}{film.gross != null ? ` · ${money(film.gross)}` : ""}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
