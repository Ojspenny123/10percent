import { absWeek, calendarDay, contractEnd, fromAbs, personBlocks, shortDate } from "@/engine/schedule";
import { MONTHS } from "@/engine/constants";
import type { GameState } from "@/engine/types";

/** "offer" is a role waiting for your answer. The engine holds the dates, but nothing is signed. */
export type JobKind = "prep" | "shoot" | "hold" | "offer";
export type CalendarJob = { kind: JobKind; title: string; projectId: string | null };
export type CalendarWeek = { abs: number; week: number; day: string; job: CalendarJob | null; also: string[] };
export type CalendarMonth = { label: string; weeks: CalendarWeek[]; notes: string[] };

/** The month a week begins in, matching formatDate. */
function monthOf(abs: number): { year: number; month: number } {
  return calendarDay(fromAbs(abs));
}

function jobsByWeek(state: GameState, personId: number): Map<number, CalendarJob[]> {
  const byWeek = new Map<number, CalendarJob[]>();
  for (const block of personBlocks(state, personId)) {
    const project = state.projects.find((row) => row.id === block.projectId);
    const hold = state.holds.find((row) => row.personId === personId && (row.projectId ?? row.id) === block.projectId);
    for (let abs = block.start; abs <= block.end; abs++) {
      let job: CalendarJob;
      if (project) {
        const season = project.seasons.find((row) => absWeek(row.prepStart) <= abs && abs < absWeek(row.shootStart) + row.shootWeeks);
        const shoot = absWeek(season?.shootStart ?? project.shootStart);
        const signed = project.clientDirector?.personId === personId || project.cast.some((member) => member.personId === personId && member.active && !member.writtenOut);
        job = { kind: !signed ? "offer" : abs < shoot ? "prep" : "shoot", title: project.title, projectId: project.id };
      } else {
        job = { kind: "hold", title: hold?.reason ?? "Hold", projectId: null };
      }
      const list = byWeek.get(abs) ?? [];
      if (!list.some((row) => row.title === job.title)) list.push(job);
      // Signed work and holds come first, so an offer never hides them.
      list.sort((a, b) => Number(a.kind === "offer") - Number(b.kind === "offer"));
      byWeek.set(abs, list);
    }
  }
  return byWeek;
}

/** Releases, premieres, pilot decisions and the end of the contract, by week. */
function datesByWeek(state: GameState, personId: number): Map<number, string[]> {
  const byWeek = new Map<number, string[]>();
  const add = (abs: number, note: string) => byWeek.set(abs, [...(byWeek.get(abs) ?? []), note]);
  for (const project of state.projects) {
    if (project.cancelled || (project.clientDirector?.personId !== personId && !project.cast.some((member) => member.personId === personId && member.active && !member.writtenOut))) continue;
    const season = project.seasons[project.seasons.length - 1];
    if (project.kind === "series" && season) add(absWeek(season.premiere), `${project.title} premieres`);
    else add(absWeek(project.release), `${project.title} is released`);
  }
  for (const hold of state.holds) {
    if (hold.personId === personId && hold.kind === "pilot") add(absWeek(hold.until ?? hold.end), `Pilot decision: ${hold.reason}`);
  }
  const client = state.clients.find((row) => row.personId === personId);
  const end = client && client.agency === "player" ? contractEnd(client) : null;
  if (end) add(absWeek(end), "Contract with you ends");
  return byWeek;
}

/** Twelve months of a client's diary. Page 0 starts with the current month. */
export function clientCalendar(state: GameState, personId: number, page = 0): CalendarMonth[] {
  const jobs = jobsByWeek(state, personId);
  const dates = datesByWeek(state, personId);
  const today = monthOf(absWeek(state.date));
  const first = today.year * 12 + today.month + page * 12;
  const months: CalendarMonth[] = [];
  for (let index = first; index < first + 12; index++) {
    const year = Math.floor(index / 12);
    const month = index % 12;
    const weeks: CalendarWeek[] = [];
    const notes: string[] = [];
    for (let abs = year * 52; abs < year * 52 + 52; abs++) {
      if (monthOf(abs).month !== month) continue;
      const [job, ...others] = jobs.get(abs) ?? [];
      weeks.push({ abs, week: fromAbs(abs).week, day: shortDate(fromAbs(abs)), job: job ?? null, also: others.map((row) => row.title) });
      for (const note of dates.get(abs) ?? []) notes.push(`${note} (${shortDate(fromAbs(abs))})`);
    }
    months.push({ label: `${MONTHS[month]} ${year}`, weeks, notes });
  }
  return months;
}

export type ClientNow = {
  free: boolean;
  /** What they are doing this week, in a sentence. */
  now: string;
  /** What comes after, if they are free. */
  next: string;
};

function monthName(abs: number): string {
  const { year, month } = monthOf(abs);
  return `${MONTHS[month]} ${year}`;
}

const VERB: Record<Exclude<JobKind, "offer">, string> = { prep: "In prep for", shoot: "Shooting", hold: "On hold:" };

/** A run of weeks for the at-a-glance view, plus the plain-English headline. */
export function clientGlance(state: GameState, personId: number, from: number, count: number): ClientNow & { weeks: CalendarWeek[]; notes: string[] } {
  const jobs = jobsByWeek(state, personId);
  const dates = datesByWeek(state, personId);
  const weeks: CalendarWeek[] = [];
  const notes: string[] = [];
  for (let abs = from; abs < from + count; abs++) {
    const [job, ...others] = jobs.get(abs) ?? [];
    weeks.push({ abs, week: fromAbs(abs).week, day: shortDate(fromAbs(abs)), job: job ?? null, also: others.map((row) => row.title) });
    for (const note of dates.get(abs) ?? []) notes.push(`${note}, ${monthName(abs)}`);
  }
  const today = absWeek(state.date);
  const current = jobs.get(today)?.[0];
  if (current && current.kind !== "offer") {
    let end = today;
    while (jobs.get(end + 1)?.some((row) => row.title === current.title)) end++;
    return { weeks, notes, free: false, now: `${VERB[current.kind]} ${current.title} until ${monthName(end)}`, next: "" };
  }
  const ahead = [...jobs.keys()].filter((abs) => abs >= today).sort((a, b) => a - b);
  const booked = ahead.find((abs) => jobs.get(abs)![0]!.kind !== "offer");
  const offered = new Set(ahead.flatMap((abs) => jobs.get(abs)!.filter((row) => row.kind === "offer").map((row) => row.title)));
  const parts = [booked === undefined ? "Nothing booked" : `${jobs.get(booked)![0]!.title} starts ${monthName(booked)}`];
  if (offered.size) parts.push(`${offered.size === 1 ? "1 offer" : `${offered.size} offers`} waiting for your answer`);
  return { weeks, notes, free: true, now: "Free now", next: parts.join(". ") };
}

/** Month headings for a run of weeks, with how many weeks each one spans. */
export function monthHeadings(from: number, count: number): { label: string; span: number }[] {
  const headings: { label: string; span: number }[] = [];
  for (let abs = from; abs < from + count; abs++) {
    const label = MONTHS[monthOf(abs).month]!.slice(0, 3);
    const last = headings[headings.length - 1];
    if (last?.label === label) last.span++;
    else headings.push({ label, span: 1 });
  }
  return headings;
}
