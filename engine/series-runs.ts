import { absWeek } from "./schedule";
import type { CastMember, GameState, Project, Season } from "./types";

export type SeriesRun = {
  /** "Seasons 1-3", or "None" when they never made it to air. */
  seasons: string;
  count: number;
  /** How many seasons the show itself has had. */
  showSeasons: number;
  episodes: number;
  aired: number;
  over: boolean;
  /** Why the run ended, or where it stands. */
  why: string;
};

function label(numbers: number[]): string {
  if (!numbers.length) return "None";
  return numbers.length === 1 ? `Season ${numbers[0]}` : `Seasons ${numbers[0]}-${numbers[numbers.length - 1]}`;
}

/** Saves made before exits were recorded: the inbox usually still says what happened. */
function fromInbox(state: GameState, project: Project, member: CastMember): string | null {
  const messages: [string, string][] = [
    [`${member.name} is written out of ${project.title}`, "The show wrote the character out"],
    [`${member.name} can't return for ${project.title}`, "Could not return: other work clashed with the shoot"],
    [`${member.name} is off ${project.title}`, "The studio did not bring the role back"],
    [`${member.name} dropped from ${project.title}`, "Left because other work clashed"],
  ];
  const hit = messages.find(([title]) => state.inbox.some((item) => item.title === title));
  return hit ? hit[1] : null;
}

export function seriesRun(state: GameState, project: Project, member: CastMember): SeriesRun {
  const pilot = project.pilot?.status;
  const talks = [...state.offers].reverse().find((offer) => offer.renewal && offer.projectId === project.id && offer.personId === member.personId);
  const notSigned = !member.writtenOut && !member.active && talks && talks.status !== "accepted" ? talks.seasonNumber : undefined;
  const joined = member.prior ? member.prior.from : member.seasonNumber ?? 1;
  const neverAired = pilot === "passed" || (project.cancelled && !project.seasons.some((season) => season.episodesAired > 0)) || (pilot === "retooled" && member.writtenOut && member.lastSeason == null);
  const theirs: Season[] = neverAired
    ? []
    : project.seasons.filter(
        (season) => season.number >= joined && !member.missed?.includes(season.number) && (notSigned == null || season.number < notSigned) && (!member.writtenOut || member.lastSeason == null || season.number <= member.lastSeason),
      );
  // Seasons from an earlier deal are already inside `theirs`, so only the current deal sets the count.
  const each = (season: Season) => (member.seasonNumber != null && season.number < member.seasonNumber ? season.episodes : Math.min(season.episodes, member.episodes ?? season.episodes));
  const episodes = theirs.reduce((sum, season) => sum + each(season), 0);
  const aired = theirs.reduce((sum, season) => sum + Math.min(each(season), season.episodesAired), 0);
  const last = project.seasons[project.seasons.length - 1];
  const final = [...project.seasons].reverse().find((season) => season.renewal === "cancelled" || season.renewal === "finale");
  const seen = theirs[theirs.length - 1];
  const after = seen ? ` after season ${seen.number}` : "";

  let over = true;
  let why: string;
  if (pilot === "passed") why = "The pilot was not picked up";
  else if (member.writtenOut) why = `${member.exit ?? fromInbox(state, project, member) ?? (neverAired ? "Recast before it aired" : "Written out of the show")}${after}`;
  else if (project.cancelled) why = neverAired ? "Cancelled before it aired" : `Show cancelled${after}`;
  else if (final?.renewal === "finale") why = `The show ended as planned after season ${final.number}`;
  else if (final) why = `Show cancelled after season ${final.number}, ${viewersLine(final)}`;
  else if (notSigned != null) {
    over = talks!.status !== "pending";
    why = over ? `No new deal was agreed for season ${notSigned}` : `Waiting on your answer for season ${notSigned}`;
  } else {
    over = false;
    why = last && absWeek(last.premiere) > absWeek(state.date) ? `Still on it: season ${last.number} to come` : "Still on the show";
  }
  return { seasons: label(theirs.map((season) => season.number)), count: theirs.length, showSeasons: project.seasons.length, episodes, aired, over, why };
}

function viewersLine(season: Season): string {
  if (!season.viewership.length) return "before it found an audience";
  const average = season.viewership.reduce((sum, value) => sum + value, 0) / season.viewership.length;
  return `which averaged ${(average / 1_000_000).toFixed(1)}M viewers`;
}
