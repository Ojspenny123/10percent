import { applyStay } from "./deals";
import { addWeeks, absWeek, formatDate, scheduleConflict } from "./schedule";
import type { CastMember, GameState, Project, Season } from "./types";

/** Signed for more seasons than they have done so far. */
export function underContract(member: CastMember): boolean {
  const deal = member.seriesDeal;
  return Boolean(deal && deal.style === "guaranteed" && deal.seasonsServed < deal.seasons);
}

/**
 * A new season is scheduled around the stars the show has signed. Their other work stays booked and
 * the shoot moves, so a guaranteed deal never ends in a date clash.
 */
export function fitAroundContracts(state: GameState, project: Project, season: Season): void {
  const signed = project.cast.filter((member) => member.isPlayerClient && member.active && !member.writtenOut && underContract(member));
  if (!signed.length) return;
  const busy = () => signed.some((member) => scheduleConflict(state, member.personId, season.prepStart, addWeeks(season.shootStart, Math.max(1, season.shootWeeks) - 1), project.id));
  let moved = 0;
  while (moved < 208 && busy()) {
    season.prepStart = addWeeks(season.prepStart, 1);
    season.shootStart = addWeeks(season.shootStart, 1);
    season.premiere = addWeeks(season.premiere, 1);
    moved += 1;
  }
  if (!moved) return;
  season.producedYear = season.prepStart.year;
  season.releasedYear = season.premiere.year;
  project.prepStart = season.prepStart;
  project.shootStart = season.shootStart;
  project.release = season.premiere;
  state.inbox.unshift({
    id: `in_${++state.seq}`,
    date: { ...state.date },
    kind: "system",
    title: `${project.title} moved its shoot`,
    body: `Season ${season.number} now starts ${formatDate(season.prepStart)}, to fit around ${signed.map((member) => member.name).join(" and ")}.`,
    href: `/projects/${project.id}`,
    read: false,
    resolved: false,
  });
}

/**
 * Guaranteed deals used to block the whole calendar for years, and the show then read its own
 * block as a clash and wrote the actor out. Removes those blocks and brings the actor back.
 */
export function repairSeriesLocks(state: GameState): void {
  const locks = (state.holds ?? []).filter((hold) => hold.kind === "series");
  if (!locks.length) return;
  state.holds = state.holds.filter((hold) => hold.kind !== "series");
  for (const lock of locks) {
    const project = state.projects.find((row) => row.id === lock.projectId);
    if (!project || project.cancelled || project.ended) continue;
    const member = project.cast.find((row) => row.personId === lock.personId);
    const client = state.clients.find((row) => row.personId === lock.personId && row.agency === "player" && row.contract);
    if (!member || !client || !member.writtenOut || !underContract(member)) continue;
    const clashed = member.exit?.startsWith("Could not return") ?? state.inbox.some((item) => item.title === `${member.name} can't return for ${project.title}`);
    const latest = project.seasons[project.seasons.length - 1];
    if (!clashed || !latest || latest.renewal === "cancelled" || latest.renewal === "finale") continue;

    const left = member.lastSeason ?? member.seasonNumber ?? 1;
    const end = addWeeks(latest.shootStart, Math.max(1, latest.shootWeeks) - 1);
    const inTime = latest.number > left && absWeek(end) >= absWeek(state.date) && !scheduleConflict(state, member.personId, latest.prepStart, end, project.id);
    member.missed = project.seasons.map((season) => season.number).filter((number) => number > left && (number < latest.number || (!inTime && number === latest.number)));
    member.writtenOut = false;
    member.active = true;
    member.isPlayerClient = true;
    delete member.exit;
    delete member.lastSeason;
    project.playerInvolved = true;
    if (inTime) applyStay(state, project, member, latest);
    state.inbox.unshift({
      id: `in_${++state.seq}`,
      date: { ...state.date },
      kind: "system",
      title: `${member.name} is back on ${project.title}`,
      body: `Their contract was cut short by mistake. They are back ${inTime ? `for season ${latest.number}` : "from the next season"}, and free to take other work between seasons.`,
      href: `/projects/${project.id}`,
      read: false,
      resolved: false,
    });
  }
}
