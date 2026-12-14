import { book } from "./actions";
import { onBreak } from "./breaks";
import { directingShare, focusLabel } from "./focus";
import { sideRng } from "./career";
import { nextId, spawnFilm } from "./generate";
import { clamp } from "./people";
import { chance } from "./rng";
import { addWeeks, formatDate, scheduleConflict, shootEnd } from "./schedule";
import { directorTakesWriting } from "./writers";
import type { BudgetTier, Catalog, Client, GameState, Project } from "./types";

export function canDirect(client: Client): boolean {
  return client.primaryFocus === "Director" || client.primaryFocus === "Both" || (client.directingAptitude ?? 0) >= 60;
}

/** How a client rates behind the camera. */
export function directorRatings(client: Client): { acclaim: number; pull: number } {
  const aptitude = client.directingAptitude ?? 40;
  return {
    acclaim: Math.round(client.directorAcclaim ?? aptitude),
    pull: Math.round(client.directorPull ?? clamp(client.filmStar * 0.7 + 10, 1, 99)),
  };
}

export function directorRate(tier: BudgetTier, acclaim: number): number {
  const base = { "micro-indie": 60_000, indie: 400_000, mid: 2_500_000, studio: 6_000_000, tentpole: 15_000_000 }[tier];
  return Math.max(5_000, Math.round((base * (0.7 + acclaim / 140)) / 1000) * 1000);
}

function roster(state: GameState): Client[] {
  return state.clients.filter((client) => client.agency === "player" && client.contract);
}

/** Puts a client behind the camera. The film shows on their calendar and career from here. */
/** Percent of the worldwide gross a director's deal pays. Top names get more, and some negotiate well. */
export function directorPoints(acclaim: number, seed: string): number {
  let hash = 11;
  for (let i = 0; i < seed.length; i++) hash = (hash * 31 + seed.charCodeAt(i)) % 10007;
  const base = acclaim >= 92 ? 3.5 : acclaim >= 85 ? 2.5 : acclaim >= 70 ? 1.8 : acclaim >= 55 ? 1.0 : 0.4;
  const roll = hash % 100;
  const lift = roll < 22 ? 2 : roll < 45 ? 1.4 : 1;
  return Math.round(base * lift * 10) / 10;
}

/** Some directors write what they direct. The same answer at the offer and when it is taken. */
export function directorWrites(client: Client, project: Project): boolean {
  let hash = 7;
  for (let i = 0; i < project.id.length; i++) hash = (hash * 31 + project.id.charCodeAt(i)) % 10007;
  return directorRatings(client).acclaim >= 50 && hash % 100 < 30;
}

export function assignDirector(state: GameState, project: Project, client: Client, fee: number, options: { writes?: boolean } = {}): void {
  const ratings = directorRatings(client);
  project.directorId = client.personId;
  project.directorName = client.name;
  project.directorAcclaim = ratings.acclaim;
  project.directorPull = ratings.pull;
  project.clientDirector = { personId: client.personId, fee, paid: false, points: directorPoints(ratings.acclaim, project.id) };
  project.playerInvolved = true;
  if (client.primaryFocus !== "Director") {
    client.focus = Math.max(directingShare(client), 30);
    client.primaryFocus = focusLabel(client.focus);
  }
  if (options.writes) directorTakesWriting(project, client, Math.round(ratings.acclaim * 0.95));
}

export function discard(state: GameState, project: Project): void {
  state.projects = state.projects.filter((row) => row.id !== project.id);
  const genre = project.genres[0];
  if (genre && state.genreTallies[genre]) state.genreTallies[genre] -= 1;
}

/** A film for them to direct, in the first stretch of their diary that is clear. */
export function directingFilm(state: GameState, catalog: Catalog, client: Client, tier: BudgetTier): Project | null {
  const exclude = new Set(roster(state).map((row) => row.personId));
  exclude.add(client.personId);
  for (let attempt = 0; attempt < 10; attempt++) {
    const film = spawnFilm(state, catalog, { forceTier: tier, windowFrom: addWeeks(state.date, attempt * 8), excludePeople: exclude });
    if (!film) continue;
    if (scheduleConflict(state, client.personId, film.prepStart, shootEnd(film), film.id)) {
      discard(state, film);
      continue;
    }
    return film;
  }
  return null;
}

/** Studios ask your directors to make films. You say yes or no. */
export function offerDirectingJobs(state: GameState, catalog: Catalog): void {
  // A job nobody answered goes to someone else.
  for (const event of state.events) {
    if (event.type !== "directing_job" && event.type !== "director_pitch") continue;
    const project = state.projects.find((row) => row.id === event.projectId);
    if (!project || project.clientDirector) continue;
    if (!event.resolved && formatDate(event.expires) !== formatDate(state.date)) continue;
    event.resolved ??= event.type === "director_pitch" ? "pitch_pass" : "directing_pass";
    discard(state, project);
  }
  for (const client of roster(state)) {
    if (onBreak(state, client.personId)) continue;
    if (client.primaryFocus !== "Director" && client.primaryFocus !== "Both") continue;
    if (state.events.some((event) => event.type === "directing_job" && event.personId === client.personId && !event.resolved)) continue;
    const rng = sideRng(state, 1300 + (client.personId % 9973));
    if (!chance(rng, 0.13 * (directingShare(client) / 100))) continue;
    const { acclaim } = directorRatings(client);
    // The best directors are offered the biggest pictures, about one job in three.
    const tier: BudgetTier = acclaim >= 88 && chance(sideRng(state, 1500 + (client.personId % 9973)), 0.35) ? "tentpole" : acclaim >= 82 ? "studio" : acclaim >= 68 ? "mid" : acclaim >= 50 ? "indie" : "micro-indie";
    const main = state.rng;
    state.rng = sideRng(state, 1400 + (client.personId % 9973));
    const film = directingFilm(state, catalog, client, tier);
    state.rng = main;
    if (!film) continue;
    const writes = directorWrites(client, film);
    const fee = writes ? Math.round((directorRate(tier, acclaim) * 1.4) / 1000) * 1000 : directorRate(tier, acclaim);
    const stars = film.cast.slice(0, 2).map((member) => member.name).join(" and ");
    const id = nextId(state, "evt");
    const title = `Directing offer: ${film.title} for ${client.name}`;
    const body = `${film.studio} want ${client.name} to ${writes ? "write and direct" : "direct"} this ${film.genres[0]!.toLowerCase()}${stars ? ` with ${stars}` : ""}. Fee $${fee.toLocaleString("en-US")}${writes ? ", writing included" : ""}. Shoots from ${formatDate(film.shootStart)} for ${film.shootWeeks} weeks.`;
    state.events.unshift({
      id,
      type: "directing_job",
      title,
      body,
      personId: client.personId,
      projectId: film.id,
      date: { ...state.date },
      expires: addWeeks(state.date, 3),
      choices: [
        { id: "directing_take", label: "Take the job", hint: "It goes on their calendar. Your commission lands when the shoot starts." },
        { id: "directing_pass", label: "Pass", hint: "The studio finds someone else." },
      ],
    });
    state.inbox.unshift({ id: `in_${++state.seq}`, date: { ...state.date }, kind: "event", title, body, refId: id, href: `/dashboard#event-${id}`, read: false, resolved: false });
  }
}

/** A director comes to you with a script they wrote and want to direct. */
export function offerDirectorPitches(state: GameState, catalog: Catalog): void {
  if (state.events.some((event) => event.type === "director_pitch" && !event.resolved)) return;
  for (const client of roster(state)) {
    if (onBreak(state, client.personId) || client.retired) continue;
    if (client.primaryFocus !== "Director" && client.primaryFocus !== "Both") continue;
    const { acclaim } = directorRatings(client);
    if (acclaim < 45) continue;
    const rng = sideRng(state, 1700 + (client.personId % 9973));
    if (!chance(rng, 0.05 * (directingShare(client) / 100))) continue;
    const tier: BudgetTier = acclaim >= 88 ? "tentpole" : acclaim >= 80 ? "studio" : acclaim >= 66 ? "mid" : "indie";
    const main = state.rng;
    state.rng = sideRng(state, 1800 + (client.personId % 9973));
    const film = directingFilm(state, catalog, client, tier);
    state.rng = main;
    if (!film) continue;
    const studioFee = Math.round((directorRate(tier, acclaim) * 1.4) / 1000) * 1000;
    const id = nextId(state, "evt");
    const title = `${client.name} has written a script: ${film.title}`;
    const body = `A ${film.genres[0]!.toLowerCase()} they want to write and direct. Studios would make it as a ${tier} picture for about $${studioFee.toLocaleString("en-US")}, writing included, or you can back a small version yourself for $100,000 and keep more of it.`;
    state.events.unshift({
      id,
      type: "director_pitch",
      title,
      body,
      personId: client.personId,
      projectId: film.id,
      date: { ...state.date },
      expires: addWeeks(state.date, 3),
      choices: [
        { id: "pitch_sell", label: "Take it to the studios", hint: "A full-size film they write and direct. Your commission lands when the shoot starts." },
        { id: "pitch_back", label: "Back a small version ($100,000)", hint: "An indie they write and direct. You spend development money and carry the risk." },
        { id: "pitch_pass", label: "Pass", hint: "They shelve the script." },
      ],
    });
    state.inbox.unshift({ id: `in_${++state.seq}`, date: { ...state.date }, kind: "event", title, body, refId: id, href: `/dashboard#event-${id}`, read: false, resolved: false });
    return;
  }
}

export function answerDirectorPitch(state: GameState, catalog: Catalog | undefined, client: Client | undefined, project: Project | undefined, choice: string): string {
  if (!project || !client) return "That script has gone.";
  if (choice === "pitch_pass") {
    discard(state, project);
    return `${client.name} puts the script in a drawer.`;
  }
  const { acclaim } = directorRatings(client);
  if (choice === "pitch_sell") {
    if (scheduleConflict(state, client.personId, project.prepStart, shootEnd(project), project.id)) {
      discard(state, project);
      return `${client.name} is no longer free for those dates, so the studios moved on.`;
    }
    assignDirector(state, project, client, directorRate(project.budgetTier, acclaim), { writes: true });
    return `${project.studio} buys it. ${client.name} is writing and directing ${project.title} from ${formatDate(project.shootStart)}.`;
  }
  const cost = 100_000;
  if (state.agency.cash < cost) {
    discard(state, project);
    return `You cannot cover the $${cost.toLocaleString("en-US")}, so ${client.name}'s script went nowhere.`;
  }
  const title = project.title;
  discard(state, project);
  if (!catalog) return `${client.name}'s film could not be set up.`;
  const small = directingFilm(state, catalog, client, "indie");
  if (!small) return `There is no room in ${client.name}'s diary for it.`;
  small.title = title;
  book(state, -cost, `Directing development · ${client.name}`, "production");
  assignDirector(state, small, client, 600_000, { writes: true });
  return `${client.name} is writing and directing ${small.title} from ${formatDate(small.shootStart)}. It is on their calendar and career.`;
}

export function answerDirectingJob(state: GameState, client: Client | undefined, project: Project | undefined, take: boolean): string {
  if (!project) return "That job has gone.";
  if (!take || !client) {
    discard(state, project);
    return "You passed on it.";
  }
  if (scheduleConflict(state, client.personId, project.prepStart, shootEnd(project), project.id)) {
    discard(state, project);
    return `${client.name} is no longer free for those dates, so the studio moved on.`;
  }
  const fee = directorRate(project.budgetTier, directorRatings(client).acclaim);
  const writes = directorWrites(client, project);
  assignDirector(state, project, client, fee, { writes });
  return `${client.name} is ${writes ? "writing and directing" : "directing"} ${project.title} from ${formatDate(project.shootStart)}.`;
}

/** What a finished film does for the client who directed it. */
export function settleDirector(state: GameState, project: Project): void {
  const deal = project.clientDirector;
  const client = deal && roster(state).find((row) => row.personId === deal.personId);
  if (!client) return;
  const critic = project.criticScore ?? 50;
  const label = project.profitLabel;
  const strong = critic >= 68 || label === "hit" || label === "blockbuster";
  const flop = !strong && (critic < 45 || label === "flop" || label === "bomb");
  const before = directorRatings(client);
  client.directorAcclaim = clamp(before.acclaim + (strong ? 7 : flop ? -6 : 2), 1, 99);
  client.directorPull = clamp(before.pull + (strong ? 8 : flop ? -5 : 1), 1, 99);
  client.directorReliability = clamp((client.directorReliability ?? 50) + (flop ? -8 : 4), 1, 99);
  client.directingAptitude = clamp((client.directingAptitude ?? 40) + (flop ? 0 : 3), 1, 99);
  client.loyalty = clamp(client.loyalty + (flop ? -2 : 4), 1, 99);
  // Directors earn points on the gross, so a strong film pays well beyond the fee.
  const gross = project.totalGross ?? 0;
  const pct = deal!.points ?? directorPoints(before.acclaim, project.id);
  const points = pct / 100;
  const owed = Math.round(gross * points);
  const bonus = Math.round((owed * (client.contract?.commission ?? 10)) / 100 / 1000) * 1000;
  if (bonus > 0) {
    book(state, bonus, `Directing backend · ${client.name} · ${project.title}`, "film");
    state.lastTurn.push(`${client.name}'s ${project.title} paid ${pct != null ? `${pct}% directing points ($${owed.toLocaleString("en-US")})` : "directing points"}. Your commission $${bonus.toLocaleString("en-US")}.`);
  }
  // Late in a career, a good film can make directing the day job.
  const age = client.birthday ? state.date.year - Number(client.birthday.slice(0, 4)) : 40;
  if (age >= 50 && strong) {
    client.focus = Math.max(directingShare(client), 80);
    client.primaryFocus = "Director";
  }
  state.inbox.unshift({
    id: `in_${++state.seq}`,
    date: { ...state.date },
    kind: "news",
    title: `${client.name}'s ${project.title} is out`,
    body: `${strong ? "A strong result" : flop ? "A rough one" : "A solid job"}: critics ${critic}. Their directing acclaim is now ${client.directorAcclaim} and pull ${client.directorPull}.`,
    href: `/projects/${project.id}`,
    read: false,
    resolved: false,
  });
}

/**
 * Debuts backed before directing made real films only blocked the calendar. Any still to finish
 * become a film.
 */
export function upgradeOldDebuts(state: GameState, catalog: Catalog): void {
  const old = state.holds.filter((hold) => /^Directing (Debut of|Short film)/.test(hold.reason));
  for (const hold of old) {
    state.holds = state.holds.filter((row) => row.id !== hold.id);
    const client = roster(state).find((row) => row.personId === hold.personId);
    if (!client) continue;
    const short = hold.reason.includes("Short film");
    const main = state.rng;
    state.rng = sideRng(state, 1500 + (client.personId % 9973));
    const film = directingFilm(state, catalog, client, short ? "micro-indie" : "indie");
    state.rng = main;
    if (!film) continue;
    assignDirector(state, film, client, short ? 100_000 : 600_000);
    // The fee was paid when it was backed.
    film.clientDirector!.paid = true;
  }
}
