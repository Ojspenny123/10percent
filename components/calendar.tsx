import Link from "next/link";
import { buttonClass } from "@/components/ui";
import type { CalendarJob, CalendarMonth, CalendarWeek } from "@/lib/calendar";

const LOOK = {
  prep: "bg-alert text-accent-dark border border-accent-soft",
  shoot: "bg-accent text-white",
  hold: "bg-warn-wash text-warn border border-warn",
  offer: "bg-white text-brand border-2 border-dashed border-brand",
} as const;

const NAME = { prep: "Prep", shoot: "Shooting", hold: "On hold", offer: "Offer waiting" } as const;

type Run = { job: CalendarJob | null; weeks: CalendarWeek[] };

/** Neighbouring weeks on the same job become one bar. */
function runs(weeks: CalendarWeek[]): Run[] {
  const out: Run[] = [];
  for (const week of weeks) {
    const last = out[out.length - 1];
    if (last && last.job?.title === week.job?.title && last.job?.kind === week.job?.kind) last.weeks.push(week);
    else out.push({ job: week.job, weeks: [week] });
  }
  return out;
}

/** An offer opens the offers page, where it can be answered. */
function jobHref(job: CalendarJob): string {
  return job.kind === "offer" ? "/offers" : `/projects/${job.projectId}`;
}

export function CalendarKey() {
  return (
    <ul className="flex flex-wrap gap-3 text-xs">
      {(["shoot", "prep", "hold", "offer"] as const).map((kind) => (
        <li key={kind} className="flex items-center gap-1.5"><span className={`inline-block size-3 ${LOOK[kind]}`} />{NAME[kind]}</li>
      ))}
      <li className="flex items-center gap-1.5"><span className="inline-block size-3 bg-wash" />Free to book</li>
    </ul>
  );
}

/** One line of weeks, for comparing clients side by side. */
export function Timeline({ weeks, today }: { weeks: CalendarWeek[]; today: number }) {
  return (
    <div className="grid gap-px" style={{ gridTemplateColumns: `repeat(${weeks.length}, minmax(0, 1fr))` }}>
      {runs(weeks).map((run) => {
        const first = run.weeks[0]!;
        const last = run.weeks[run.weeks.length - 1]!;
        const title = run.job ? `${NAME[run.job.kind]}: ${run.job.title}` : "Free";
        const label = `${title}, ${run.weeks.length === 1 ? `week ${first.week}` : `weeks ${first.week} to ${last.week}`}`;
        const box = `block h-7 overflow-hidden whitespace-nowrap px-1 text-xs leading-7 ${run.job ? LOOK[run.job.kind] : "bg-wash"} ${run.weeks.some((week) => week.abs === today) ? "border-l-4 border-l-ink" : ""}`;
        const text = run.job && run.weeks.length > 3 ? run.job.title : "";
        return (
          <div key={first.abs} style={{ gridColumn: `span ${run.weeks.length}` }} className="min-w-0" title={label}>
            {run.job?.projectId ? <Link href={jobHref(run.job)} className={box} aria-label={label}>{text}</Link> : <span className={box}><span className="sr-only">{label}</span>{text}</span>}
          </div>
        );
      })}
    </div>
  );
}

export function ClientCalendar({ months, today, page, href }: { months: CalendarMonth[]; today: number; page: number; href: (page: number) => string }) {
  return (
    <section aria-label="Calendar">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <CalendarKey />
        <div className="flex gap-2 text-sm">
          {page > 0 ? <Link href={href(page - 1)} className={buttonClass("secondary")} scroll={false}>Earlier</Link> : null}
          <Link href={href(page + 1)} className={buttonClass("secondary")} scroll={false}>Later</Link>
        </div>
      </div>
      <ol className="mt-3 border-t border-brand">
        {months.map((month) => (
          <li key={month.label} className="border-b border-line py-2 sm:grid sm:grid-cols-[9rem_minmax(0,1fr)] sm:gap-3">
            <h3 className="text-sm font-black">{month.label}</h3>
            <div>
              <ul className="grid grid-cols-5 gap-1">
                {runs(month.weeks).map((run) => {
                  const first = run.weeks[0]!;
                  const last = run.weeks[run.weeks.length - 1]!;
                  const span = run.weeks.length === 1 ? `Week ${first.week}` : `Weeks ${first.week} to ${last.week}`;
                  const also = [...new Set(run.weeks.flatMap((week) => week.also))];
                  const title = run.job ? [run.job.title, ...also].join(" + ") : "Free";
                  const now = run.weeks.some((week) => week.abs === today);
                  const box = `block h-full min-w-0 px-1.5 py-1 text-xs ${run.job ? LOOK[run.job.kind] : "bg-wash text-muted"} ${now ? "outline outline-2 outline-ink" : ""}`;
                  const body = (
                    <>
                      <span className="block truncate font-medium">{title}</span>
                      <span className="block truncate">{now ? "Now · " : ""}{run.job ? `${NAME[run.job.kind]} · ` : ""}{span}</span>
                    </>
                  );
                  return (
                    <li key={first.abs} style={{ gridColumn: `span ${run.weeks.length}` }} className="min-w-0" title={`${title}. ${span}`}>
                      {run.job?.projectId ? <Link href={jobHref(run.job)} className={box}>{body}</Link> : <span className={box}>{body}</span>}
                    </li>
                  );
                })}
              </ul>
              {month.notes.map((note) => <p key={note} className="mt-1 text-xs text-accent">{note}</p>)}
            </div>
          </li>
        ))}
      </ol>
    </section>
  );
}
