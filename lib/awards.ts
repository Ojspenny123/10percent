import type { AwardNominee, AwardRecord, GameState, Project } from "@/engine/types";

/** The shows that hand out awards, by the names people use for them. */
export const AWARD_SHOWS = [
  { id: "oscars", name: "Oscars" },
  { id: "globes", name: "Golden Globes" },
  { id: "bafta", name: "BAFTAs" },
  { id: "sag", name: "SAG Awards" },
  { id: "critics", name: "Critics Circle" },
  { id: "emmys", name: "Emmys" },
  { id: "razzies", name: "Razzies" },
];

export type Tally = { nominations: number; wins: number };
export type ShowTally = Tally & { id: string; name: string };
export type NamedTally = Tally & { personId: number | undefined; name: string };

/**
 * Whether a nomination counts as the agency's: the nominee is a client now or was one on that job,
 * or it is a picture with one of your clients in it.
 */
export function yoursChecker(state: GameState): (nominee: AwardNominee) => boolean {
  const clients = new Set(state.clients.filter((client) => client.agency === "player").map((client) => client.personId));
  const projects = new Map<string, Project>(state.projects.map((project) => [project.id, project]));
  return (nominee) => {
    const project = projects.get(nominee.projectId);
    if (nominee.personId == null) return Boolean(project?.playerInvolved);
    return clients.has(nominee.personId) || Boolean(project?.cast.some((member) => member.personId === nominee.personId && member.isPlayerClient));
  };
}

/** Nominations and wins for the agency, show by show and name by name. */
export function agencyTallies(state: GameState, showId?: string): { total: Tally; shows: ShowTally[]; names: NamedTally[] } {
  const yours = yoursChecker(state);
  const shows: ShowTally[] = AWARD_SHOWS.map((show) => ({ ...show, nominations: 0, wins: 0 }));
  const names = new Map<string, NamedTally>();
  const total: Tally = { nominations: 0, wins: 0 };
  for (const award of state.awards) {
    const show = shows.find((row) => row.id === award.ceremonyId);
    award.nominees.forEach((nominee, index) => {
      if (!yours(nominee)) return;
      const won = index === award.winnerIndex ? 1 : 0;
      if (show) {
        show.nominations += 1;
        show.wins += won;
      }
      // A Razzie is nothing to add to the trophy count, so it only shows when picked.
      if (showId ? award.ceremonyId !== showId : award.ceremonyId === "razzies") return;
      total.nominations += 1;
      total.wins += won;
      const key = String(nominee.personId ?? nominee.name);
      const row = names.get(key) ?? { personId: nominee.personId, name: nominee.name, nominations: 0, wins: 0 };
      row.nominations += 1;
      row.wins += won;
      names.set(key, row);
    });
  }
  return { total, shows, names: [...names.values()].sort((a, b) => b.wins - a.wins || b.nominations - a.nominations || a.name.localeCompare(b.name)) };
}

/** Years with results for a show (or any show), newest first. */
export function awardYears(awards: AwardRecord[], showId?: string): number[] {
  return [...new Set(awards.filter((award) => !showId || award.ceremonyId === showId).map((award) => award.year))].sort((a, b) => b - a);
}
