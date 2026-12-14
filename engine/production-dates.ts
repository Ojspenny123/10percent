/** Who is free when for your own pictures, and moving the dates to fit them. */
import { plannedRelease, releaseBoost } from "./studio";
import { book } from "./actions";
import { addWeeks, absWeek, formatDate, fromAbs, personBlocks } from "./schedule";
import type { ActionResult, GameState, Production } from "./types";

/** Weeks of prep before the cameras roll, and the soonest a shoot can be set. */
const PREP = 2;
export const SOONEST = 3;
export const LATEST = 104;

/** When this picture shoots. Saves from before dates were fixed count from today. */
export function productionWindow(state: GameState, production: Production) {
  const project = production.projectId ? state.projects.find((row) => row.id === production.projectId) : undefined;
  const planned = production.shootStart ?? addWeeks(state.date, production.shootInWeeks);
  // A date that has slipped past is pushed to the soonest that still allows prep.
  const shootStart = project?.shootStart ?? (absWeek(planned) < absWeek(state.date) + SOONEST ? addWeeks(state.date, SOONEST) : planned);
  const weeks = project?.shootWeeks ?? production.shootWeeks;
  return { prepStart: project?.prepStart ?? addWeeks(shootStart, -PREP), shootStart, finish: addWeeks(shootStart, weeks), weeks };
}

/** Booked weeks for an actor, with what has them, leaving this picture out. */
export function actorBusy(state: GameState, personId: number, production?: Production): Map<number, string> {
  const busy = new Map<number, string>();
  for (const block of personBlocks(state, personId, production?.projectId ?? undefined)) {
    const title = state.projects.find((row) => row.id === block.projectId)?.title ?? state.holds.find((row) => (row.projectId ?? row.id) === block.projectId)?.reason ?? "a hold";
    for (let abs = block.start; abs <= block.end; abs++) busy.set(abs, title);
  }
  for (const other of otherPackages(state, production)) {
    if (other.cast.some((member) => member.personId === personId)) addPackage(state, other, busy);
  }
  return busy;
}

export function directorBusy(state: GameState, directorId: number, production?: Production): Map<number, string> {
  const busy = new Map<number, string>();
  for (const project of state.projects) {
    if (project.directorId !== directorId || project.cancelled || project.ended || project.id === production?.projectId) continue;
    for (let abs = absWeek(project.prepStart); abs < absWeek(project.shootStart) + project.shootWeeks; abs++) busy.set(abs, project.title);
  }
  // Holds, breaks and booked blocks count for a director who is also a client.
  for (const block of personBlocks(state, directorId, production?.projectId ?? undefined)) {
    const title = state.projects.find((row) => row.id === block.projectId)?.title ?? state.holds.find((row) => (row.projectId ?? row.id) === block.projectId)?.reason ?? "a hold";
    for (let abs = block.start; abs <= block.end; abs++) if (!busy.has(abs)) busy.set(abs, title);
  }
  for (const other of otherPackages(state, production)) if (other.directorId === directorId) addPackage(state, other, busy);
  return busy;
}

function otherPackages(state: GameState, production?: Production): Production[] {
  return (state.productions ?? []).filter((row) => row.id !== production?.id && row.stage === "packaging");
}

function addPackage(state: GameState, other: Production, busy: Map<number, string>): void {
  const window = productionWindow(state, other);
  const title = other.concepts[other.conceptIndex ?? 0]?.title ?? "another of your pictures";
  for (let abs = absWeek(window.prepStart); abs <= absWeek(window.finish); abs++) busy.set(abs, title);
}

/** The first thing in the way of shooting from `start`, or null when the dates are clear. */
export function clashAt(busy: Map<number, string>, start: number, weeks: number): string | null {
  for (let abs = start - PREP; abs <= start + weeks; abs++) {
    const title = busy.get(abs);
    if (title) return title;
  }
  return null;
}

/** The soonest shoot start on or after `from` when all these diaries are clear. */
export function firstOpenStart(state: GameState, diaries: Map<number, string>[], weeks: number, from = absWeek(state.date) + SOONEST): number | null {
  for (let start = from; start <= absWeek(state.date) + LATEST; start++) {
    if (diaries.every((busy) => !clashAt(busy, start, weeks))) return start;
  }
  return null;
}

/** Diaries of everyone already attached to the picture. */
export function attachedDiaries(state: GameState, production: Production): Map<number, string>[] {
  const diaries = production.cast.map((member) => actorBusy(state, member.personId, production));
  if (production.directorId) diaries.push(directorBusy(state, production.directorId, production));
  return diaries;
}

/** What it costs to move a picture that already has its money. */
export function moveFee(production: Production): number {
  return production.stage === "financed" ? Math.round((production.budget * 0.02) / 1000) * 1000 : 0;
}

export function canMoveDates(state: GameState, production: Production): boolean {
  if (production.stage === "development" || production.stage === "packaging") return true;
  if (production.stage !== "financed") return false;
  const project = state.projects.find((row) => row.id === production.projectId);
  return Boolean(project && !project.ended && !project.cancelled && absWeek(state.date) < absWeek(project.prepStart));
}

export function setShootDates(input: GameState, productionId: string, start: number, weeks?: number): ActionResult {
  const state = structuredClone(input);
  const production = state.productions?.find((row) => row.id === productionId);
  const refuse = (message: string): ActionResult => ({ state: input, ok: false, message });
  if (!production) return refuse("That production is gone.");
  if (!canMoveDates(state, production)) return refuse("The dates are locked once prep has started.");
  const now = absWeek(state.date);
  if (!Number.isFinite(start) || start < now + SOONEST || start > now + LATEST) return refuse("Pick a date at least three weeks away and within two years.");
  const project = production.projectId ? state.projects.find((row) => row.id === production.projectId) : undefined;
  const length = project ? project.shootWeeks : Math.max(3, Math.min(18, Math.round(weeks || production.shootWeeks)));
  const clashes = production.cast.flatMap((member) => {
    const title = clashAt(actorBusy(state, member.personId, production), start, length);
    return title ? [`${member.name} (${title})`] : [];
  });
  if (clashes.length) return refuse(`Those dates clash for ${clashes.join(", ")}.`);
  const directorClash = production.directorId ? clashAt(directorBusy(state, production.directorId, production), start, length) : null;
  if (directorClash) return refuse(`${production.directorName} is on ${directorClash} then.`);
  const shootStart = fromAbs(start);
  if (project) {
    if (absWeek(shootStart) === absWeek(project.shootStart)) return refuse("It already shoots then.");
    const fee = moveFee(production);
    if (state.agency.cash < fee) return refuse("Cash does not cover the cost of moving the dates.");
    const shift = start - absWeek(project.shootStart);
    if (fee) book(state, -fee, `Reschedule · ${project.title}`, "production");
    project.shootStart = shootStart;
    project.prepStart = addWeeks(shootStart, -PREP);
    // A chosen season stays chosen. Otherwise the opening moves with the shoot.
    project.release = (production.slot ?? "asap") === "asap" ? addWeeks(project.release, shift) : plannedRelease({ ...production, shootWeeks: length }, shootStart);
    if (project.releaseBoost != null) project.releaseBoost = releaseBoost(state, production, project.release);
  }
  production.shootStart = shootStart;
  production.shootWeeks = length;
  production.shootInWeeks = start - now;
  return {
    state,
    ok: true,
    message: `Shoot set for ${formatDate(shootStart)}, ${length} weeks.`,
    href: `/productions/${production.id}`,
  };
}
