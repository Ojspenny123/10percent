import { sideRng } from "./career";
import { rememberTitle } from "./generate";
import { int, type RngState } from "./rng";
import { scheduleConflict, shootEnd } from "./schedule";
import type { CastMember, GameState, Project } from "./types";

export const FRANCHISE_MODEL = 2;

const SUBTITLES = [
  "Reckoning", "Afterlight", "Homecoming", "The Long Way", "Fallout", "Dead Reckoning", "New Blood", "Aftermath", "The Last Stand", "Crossfire",
  "Legacy", "Nightfall", "Unfinished Business", "The Reunion", "Higher Ground", "No Way Back", "Rising Tide", "The Reckoning Deep", "Second Chances", "Breaking Point",
  "Origins", "Redemption", "Revenge", "Ground Zero", "Back to the Start", "The Final Hour", "Blood Ties", "Shadow Line", "Retribution", "Point of No Return",
  "The Long Night", "Dark Horizon", "Old Debts", "Return Fire", "Under Siege", "The Next Chapter", "Last Light", "Burning Bridges", "Wild Card", "Full Circle",
  "Zero Hour", "The Hunt", "Open Season", "Borrowed Time", "Cold Front", "The Turning", "Endgame", "Iron Will", "House Rules", "The Long Goodbye",
];

/**
 * Every sequel is named "Franchise: Subtitle", the same way each time, so a series is easy to follow.
 * The franchise keeps the first film's name, which is how they are grouped. A sequel never gets an unrelated name.
 */
export function franchiseTitle(state: GameState, series: string, _genre: string, salt: number): string {
  void _genre;
  const rng: RngState = sideRng(state, salt);
  const used = new Set(state.usedTitles);
  const root = series.split(":")[0]!.trim();
  const from = int(rng, 0, SUBTITLES.length - 1);
  for (let step = 0; step < SUBTITLES.length; step++) {
    const title = `${root}: ${SUBTITLES[(from + step) % SUBTITLES.length]}`;
    if (!used.has(title.toLowerCase())) return title;
  }
  // Every subtitle is taken, so number the chapters.
  for (let chapter = 2; chapter < 99; chapter++) {
    const title = `${root}: Chapter ${chapter}`;
    if (!used.has(title.toLowerCase())) return title;
  }
  let chapter = 100;
  while (used.has(`${root}: chapter ${chapter}`.toLowerCase())) chapter += 1;
  return `${root}: Chapter ${chapter}`;
}

export function franchiseOf(project: Project): string {
  return project.franchiseId ?? project.id;
}

/** Every film in a franchise, first to last. */
export function franchiseFilms(state: GameState, franchiseId: string): Project[] {
  return state.projects
    .filter((project) => project.kind === "film" && franchiseOf(project) === franchiseId)
    .sort((a, b) => a.sequelNumber - b.sequelNumber || a.release.year - b.release.year || a.release.week - b.release.week);
}

/** The first film they made in the franchise: it sets who they play from then on. */
export function firstOutingFor(state: GameState, franchiseId: string, personId: number): { project: Project; member: CastMember } | null {
  for (const project of franchiseFilms(state, franchiseId)) {
    if (project.cancelled) continue;
    const member = project.cast.find((row) => row.personId === personId && !row.writtenOut);
    if (member) return { project, member };
  }
  return null;
}

/**
 * Makes a new sequel belong to its franchise: same kind of film, same director and studio, and the
 * co-stars who are free come back as the same characters.
 */
export function carryOver(state: GameState, sequel: Project, source: Project, personId: number, living?: Set<number>): void {
  sequel.genres = [...source.genres];
  sequel.studio = source.studio;
  sequel.directorId = source.directorId;
  sequel.directorName = source.directorName;
  sequel.directorPull = source.directorPull;
  sequel.directorAcclaim = source.directorAcclaim;
  const lead = source.cast.find((member) => member.personId === personId);
  sequel.logline = `${lead?.character ?? "The old crew"} returns in the next chapter of ${source.title}.`;
  if (sequel.openRole?.forPersonId === personId && lead) sequel.openRole.character = lead.character;
  const finish = shootEnd(sequel);
  for (const old of source.cast) {
    if (old.personId === personId || old.isPlayerClient || old.writtenOut) continue;
    if (living && !living.has(old.personId)) continue;
    if (sequel.cast.some((member) => member.personId === old.personId)) continue;
    if (scheduleConflict(state, old.personId, sequel.prepStart, finish, sequel.id)) continue;
    // They take the place of whoever was pencilled into that part.
    const slot = sequel.cast.findIndex((member) => member.role === old.role && !member.isPlayerClient && !source.cast.some((row) => row.personId === member.personId));
    const returning: CastMember = { ...old, active: true, bonuses: undefined, billing: slot >= 0 ? sequel.cast[slot]!.billing : old.billing };
    if (slot >= 0) sequel.cast[slot] = returning;
    else sequel.cast.push(returning);
  }
}

/** Sequels already in a save get their characters back, and unreleased ones their genre and director. */
export function migrateFranchises(state: GameState): void {
  const from = state.franchiseModel ?? 0;
  if (from >= FRANCHISE_MODEL) return;
  state.franchiseModel = FRANCHISE_MODEL;
  if (from < 1) restoreContinuity(state);
  if (from < 2) renameNumberedSequels(state);
}

/** Sequels still to come out lose their "Part 2" names. Released films keep the names they opened under. */
function renameNumberedSequels(state: GameState): void {
  for (const [index, project] of state.projects.entries()) {
    const numbered = project.title.match(/^(.*): Part \d+$/);
    if (!numbered || !project.franchiseId || project.totalGross != null || project.cancelled) continue;
    const old = project.title;
    project.title = franchiseTitle(state, numbered[1]!, project.genres[0]!, 400 + index);
    project.logline = project.logline.replace(old, numbered[1]!);
    rememberTitle(state, project.title);
  }
}

function restoreContinuity(state: GameState): void {
  for (const project of state.projects) {
    if (project.kind !== "film" || !project.franchiseId || project.franchiseId === project.id || project.cancelled) continue;
    const mine = [...project.cast.filter((member) => member.isPlayerClient).map((member) => member.personId), ...(project.openRole?.forPersonId != null ? [project.openRole.forPersonId] : [])];
    for (const personId of mine) {
      const first = firstOutingFor(state, project.franchiseId, personId);
      if (!first || first.project.id === project.id) continue;
      const character = first.member.character;
      const member = project.cast.find((row) => row.personId === personId);
      if (member) member.character = character;
      if (project.openRole?.forPersonId === personId) project.openRole.character = character;
      for (const offer of state.offers) if (offer.projectId === project.id && offer.personId === personId) offer.character = character;
      if (project.totalGross == null) {
        carryOver(state, project, first.project, personId);
        for (const offer of state.offers) if (offer.projectId === project.id) offer.studio = first.project.studio;
      }
    }
  }
}
