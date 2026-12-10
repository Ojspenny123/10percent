import { takings } from "./box-office";
import { absWeek, addWeeks } from "./schedule";
import type { ChallengeId, Client, GameState, Project } from "./types";

export const RESCUE_TARGET = 750_000;
export const RESCUE_WEEKS = 156;

export const CHALLENGES: Record<ChallengeId, { label: string; pitch: string; goal: string }> = {
  rescue: {
    label: "Rescue a failing agency",
    pitch: "$120,000 left, three unhappy clients and a bad name.",
    goal: "Get $750,000 in the bank within three years.",
  },
  unknowns: {
    label: "Unknowns only",
    pitch: "You may only sign people who are not yet famous.",
    goal: "Make one of them A-list.",
  },
};

/** In the unknowns challenge, a famous name can only be someone you made. */
export function challengeBlocks(state: GameState, client: Client): boolean {
  if (state.challenge?.id !== "unknowns") return false;
  if (client.fame === "Unknown" || client.fame === "Working") return false;
  return !state.projects.some((project) => project.cast.some((member) => member.personId === client.personId && member.isPlayerClient));
}

function yourFilms(state: GameState): Project[] {
  return state.projects.filter((project) => project.kind === "film" && project.playerInvolved && !project.historical && !project.cancelled);
}

/** Award wins for work your client did while you represented them. */
export function yourWins(state: GameState) {
  const projects = new Map(state.projects.map((project) => [project.id, project]));
  return state.awards.flatMap((award) => {
    const winner = award.nominees[award.winnerIndex];
    if (!winner?.personId || award.ceremonyId === "razzies") return [];
    const mine = projects.get(winner.projectId)?.cast.some((member) => member.personId === winner.personId && member.isPlayerClient);
    return mine ? [{ award, winner }] : [];
  });
}

const signed = (state: GameState) => state.clients.filter((client) => client.agency === "player" && client.contract);

export const ACHIEVEMENTS: { id: string; label: string; how: string; met: (state: GameState) => boolean }[] = [
  { id: "first_client", label: "Open for business", how: "Sign your first client.", met: (s) => signed(s).length >= 1 },
  { id: "five_clients", label: "A real roster", how: "Represent five clients at once.", met: (s) => signed(s).length >= 5 },
  { id: "ten_clients", label: "Full waiting room", how: "Represent ten clients at once.", met: (s) => signed(s).length >= 10 },
  { id: "first_release", label: "Opening night", how: "See a client's film released.", met: (s) => yourFilms(s).some((p) => p.ended) },
  { id: "hundred_million", label: "Nine figures", how: "A client's film takes $100M.", met: (s) => yourFilms(s).some((p) => takings(p, s.date).total >= 100_000_000) },
  { id: "billion", label: "The billion club", how: "A client's film takes $1B.", met: (s) => yourFilms(s).some((p) => takings(p, s.date).total >= 1_000_000_000) },
  { id: "first_award", label: "On the mantelpiece", how: "A client wins an award.", met: (s) => yourWins(s).length > 0 },
  { id: "first_oscar", label: "And the Oscar goes to", how: "A client wins an Academy Award.", met: (s) => yourWins(s).some((row) => row.award.ceremonyId === "oscars") },
  { id: "million", label: "Comfortable", how: "Hold $1M in cash.", met: (s) => s.agency.cash >= 1_000_000 },
  { id: "ten_million", label: "Corner office", how: "Hold $10M in cash.", met: (s) => s.agency.cash >= 10_000_000 },
  { id: "reputation", label: "The first call", how: "Reach 80 reputation.", met: (s) => s.agency.reputation >= 80 },
  { id: "producer", label: "Our own picture", how: "Release one of your own productions.", met: (s) => (s.productions ?? []).some((p) => p.stage === "released") },
  { id: "homegrown", label: "Found and made", how: "A client your scouts or the new year turned up becomes A-list.", met: (s) => signed(s).some((c) => c.personId >= 900_000_000 && (c.fame === "A-list" || c.fame === "Icon")) },
];

// The id does not come from state.seq, so an unlock never shifts later random rolls.
function announce(state: GameState, key: string, title: string, body: string): void {
  state.inbox.unshift({ id: `in_record_${key}`, date: { ...state.date }, kind: "system", title, body, href: "/legacy", read: false, resolved: false });
}

function checkChallenge(state: GameState): void {
  const challenge = state.challenge;
  if (!challenge || challenge.done || challenge.failed) return;
  const won = challenge.id === "rescue"
    ? state.agency.cash >= RESCUE_TARGET
    : signed(state).some((client) => client.fame === "A-list" || client.fame === "Icon");
  if (won) {
    challenge.done = { ...state.date };
    announce(state, "challenge", `Challenge complete: ${CHALLENGES[challenge.id].label}`, "You did it. The game carries on for as long as you like.");
  } else if (challenge.id === "rescue" && absWeek(state.date) >= absWeek(addWeeks(challenge.started, RESCUE_WEEKS))) {
    challenge.failed = { ...state.date };
    announce(state, "challenge", "Challenge missed: Rescue a failing agency", "Three years are up. You can keep playing, or open a new agency and try again.");
  }
}

export function tickRecords(state: GameState): void {
  const have = new Set((state.achievements ?? []).map((row) => row.id));
  for (const achievement of ACHIEVEMENTS) {
    if (have.has(achievement.id) || !achievement.met(state)) continue;
    state.achievements = [...(state.achievements ?? []), { id: achievement.id, date: { ...state.date } }];
    announce(state, achievement.id, `Achievement: ${achievement.label}`, achievement.how);
  }
  checkChallenge(state);
}

export function hallOfFame(state: GameState) {
  const films = yourFilms(state)
    .map((project) => ({ ...project, totalGross: takings(project, state.date).total }))
    .filter((project) => project.totalGross > 0);
  const deals = state.projects.flatMap((project) =>
    project.cancelled || project.historical ? [] : project.cast.filter((member) => member.isPlayerClient).map((member) => ({ project, member })),
  );
  const wins = new Map<number, { name: string; wins: number }>();
  for (const { winner } of yourWins(state)) {
    const row = wins.get(winner.personId!) ?? { name: winner.name, wins: 0 };
    row.wins += 1;
    wins.set(winner.personId!, row);
  }
  const yours = new Set(deals.map((deal) => deal.member.personId));
  return {
    hits: [...films].sort((a, b) => b.totalGross - a.totalGross).slice(0, 10),
    reviewed: films.filter((project) => project.criticScore != null).sort((a, b) => b.criticScore! - a.criticScore!).slice(0, 5),
    deals: deals.sort((a, b) => b.member.fee - a.member.fee).slice(0, 5),
    winners: [...wins].map(([personId, row]) => ({ personId, ...row })).sort((a, b) => b.wins - a.wins).slice(0, 5),
    legends: state.clients.filter((client) => client.retired && yours.has(client.personId)),
  };
}
