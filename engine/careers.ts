/**
 * How people change over the years: ageing, retirement, television work,
 * and the rise and fall of actors who are not on anyone's books.
 */
import { awardWeight } from "./awards";
import { ERA_START } from "./constants";
import { INVENTED_FROM, SCOUT_PLACES, inventActor } from "./newcomers";
import { ageOn, careerStageFor, clamp, fameFromStar, roleWeight } from "./people";
import { chance, int, makeRng, next, pick } from "./rng";
import { absWeek } from "./schedule";
import type { Catalog, CatalogPerson, Client, GameState, Project, Season } from "./types";

type Change = { talent: number; range: number; starPower: number; marketability: number; reputation: number };

/** What one year at a given age does to someone. */
export function yearAtAge(age: number): Change {
  if (age < 26) return { talent: 3, range: 2, starPower: 1, marketability: 1, reputation: 0 };
  if (age < 35) return { talent: 1, range: 1, starPower: 1, marketability: 0, reputation: 0 };
  if (age < 50) return { talent: 1, range: 0, starPower: 0, marketability: 0, reputation: 1 };
  if (age < 65) return { talent: 0, range: 0, starPower: -1, marketability: -1, reputation: 1 };
  return { talent: 0, range: 0, starPower: -2, marketability: -3, reputation: 0 };
}

/** The age someone not on any books stops working. Fixed per person. */
export function retirementAge(personId: number): number {
  return 72 + (Math.imul(personId, 2654435761) >>> 0) % 16;
}

function sumYears(birthYear: number, from: number, to: number): Change {
  const total: Change = { talent: 0, range: 0, starPower: 0, marketability: 0, reputation: 0 };
  for (let year = from + 1; year <= to; year++) {
    const step = yearAtAge(year - birthYear);
    for (const key of Object.keys(total) as (keyof Change)[]) total[key] += step[key];
  }
  for (const key of Object.keys(total) as (keyof Change)[]) total[key] = Math.max(-30, Math.min(30, total[key]));
  return total;
}

const cache = new WeakMap<Catalog, { key: string; catalog: Catalog }>();

/**
 * The actor catalog as it stands in this save: everyone has aged, the year's
 * movers have moved and the retired have gone. Safe to call repeatedly.
 */
export function livingCatalog(state: GameState, catalog: Catalog): Catalog {
  const start = ERA_START[state.era];
  const year = state.date.year;
  const movers = state.world?.movers ?? {};
  const retired = new Set(state.retired ?? []);
  const key = `${state.seed}:${state.era}:${year}:${state.world?.year ?? 0}:${retired.size}:${state.invented ?? 0}`;
  const hit = cache.get(catalog);
  if (hit?.key === key) return hit.catalog;
  const actors: CatalogPerson[] = [];
  const everyone = [...catalog.actors.filter((person) => person.id < INVENTED_FROM), ...(state.newcomers ?? [])];
  for (const person of everyone) {
    if (retired.has(person.id)) continue;
    const birthYear = Number(person.birthday?.slice(0, 4)) || 0;
    // People who were already past it when the game began are left alone.
    if (birthYear && year - birthYear >= retirementAge(person.id) && start - birthYear < retirementAge(person.id)) continue;
    const since = person.joined ?? start;
    const aged = birthYear && year > since ? sumYears(birthYear, since, year) : null;
    const moved = movers[person.id];
    if (!aged && !moved) {
      actors.push(person);
      continue;
    }
    actors.push({
      ...person,
      drift: {
        talent: aged?.talent ?? 0,
        range: aged?.range ?? 0,
        starPower: (aged?.starPower ?? 0) + (moved?.starPower ?? 0),
        marketability: (aged?.marketability ?? 0) + Math.round((moved?.starPower ?? 0) / 2),
        reputation: aged?.reputation ?? 0,
        buzz: moved && moved.year === year ? moved.buzz : 0,
      },
    });
  }
  const living = { actors, directors: catalog.directors };
  cache.set(catalog, { key, catalog: living });
  // The living catalog is its own answer, so wrapping it twice changes nothing.
  cache.set(living, { key, catalog: living });
  return living;
}

/** Each new year some unknowns break out and some names slide. */
function moveTheWorld(state: GameState, catalog: Catalog): void {
  const rng = makeRng(((Math.imul(state.seed || 1, 31) + state.date.year * 7919) >>> 0) || 1);
  const taken = new Set(state.clients.map((client) => client.personId));
  const pool = catalog.actors.filter((person) => !taken.has(person.id));
  const ageOf = (person: CatalogPerson) => ageOn(person.birthday, state.date) ?? 40;
  const risers = pool.filter((person) => ageOf(person) >= 18 && ageOf(person) < 36 && person.standing !== "icon" && person.standing !== "star");
  const faders = pool.filter((person) => person.standing === "star" || person.standing === "icon" || person.standing === "known");
  const movers = { ...(state.world?.movers ?? {}) };
  const draw = (list: CatalogPerson[], count: number) => {
    const left = [...list];
    const out: CatalogPerson[] = [];
    while (out.length < count && left.length) out.push(left.splice(Math.floor(next(rng) * left.length), 1)[0]!);
    return out;
  };
  const up = draw(risers, 12);
  const down = draw(faders, 6);
  for (const person of up) movers[person.id] = { starPower: (movers[person.id]?.starPower ?? 0) + int(rng, 10, 20), buzz: int(rng, 15, 30), year: state.date.year };
  for (const person of down) movers[person.id] = { starPower: (movers[person.id]?.starPower ?? 0) - int(rng, 6, 12), buzz: 0, year: state.date.year };
  state.world = { year: state.date.year, movers, up: up.map((person) => person.id), down: down.map((person) => person.id) };
  if (up.length) {
    state.news.unshift({
      id: `news_${++state.seq}`,
      date: { ...state.date },
      headline: `Breakouts to watch in ${state.date.year}`,
      body: `${up.slice(0, 4).map((person) => person.name).join(", ")} are on every casting list.`,
    });
  }
}

function tell(state: GameState, title: string, body: string, href: string): void {
  state.inbox.unshift({ id: `in_${++state.seq}`, date: { ...state.date }, kind: "system", title, body, href, read: false, resolved: false });
}

function hasWorkAhead(state: GameState, personId: number): boolean {
  const now = absWeek(state.date);
  return state.projects.some((project) => !project.cancelled && !project.ended && absWeek(project.release) >= now && project.cast.some((member) => member.personId === personId && member.active && !member.writtenOut));
}

function retire(state: GameState, client: Client): void {
  client.retired = true;
  const yours = client.agency === "player";
  client.agency = "unsigned";
  client.contract = null;
  client.rivalId = null;
  state.retired = [...(state.retired ?? []), client.personId];
  for (const offer of state.offers) {
    if (offer.personId !== client.personId || offer.status !== "pending") continue;
    offer.status = "expired";
    const project = state.projects.find((row) => row.id === offer.projectId);
    if (project?.openRole?.forPersonId === client.personId) project.openRole = null;
  }
  if (yours) tell(state, `${client.name} has retired`, "A long career ends here. Their record stays in your files.", `/actors/${client.personId}`);
}

function ageClient(state: GameState, client: Client): void {
  const age = ageOn(client.birthday, state.date);
  if (age == null) return;
  const rng = makeRng(((Math.imul(client.personId, 97) + state.date.year * 13 + (state.seed || 1)) >>> 0) || 1);
  const step = yearAtAge(age);
  const wobble = (value: number) => (value === 0 ? 0 : value + (next(rng) < 0.35 ? Math.sign(value) : 0));
  const stats = client.stats;
  for (const key of ["talent", "range", "starPower", "marketability", "reputation"] as const) {
    const delta = wobble(step[key]);
    if (!delta) continue;
    stats[key] = clamp(stats[key] + delta, 1, 99);
    client.statWhy[key] = `Turning ${age}: ${delta > 0 ? "+" : ""}${delta}.`;
  }
  if (age >= 50) {
    client.filmStar = clamp(client.filmStar - 1, 1, 99);
    client.tvStar = clamp(client.tvStar - (age >= 65 ? 2 : 0), 1, 99);
  }
  // Old trophies count for less as the years pass, so nobody is an Icon at ninety on the strength of one good decade.
  const wins = awardWeight(client) * (age >= 75 ? 0.25 : age >= 65 ? 0.6 : 1);
  client.fame = fameFromStar(stats.starPower, wins);
  client.careerStage = careerStageFor(age, stats.starPower, 0);
  if (age >= 68 && (age >= 78 || !hasWorkAhead(state, client.personId)) && chance(rng, Math.min(0.5, (age - 67) * 0.04))) retire(state, client);
}

/** Runs once, in the first week of each year. */
export function newYearForPeople(state: GameState, catalog: Catalog): void {
  if (state.date.week !== 1) return;
  for (const client of state.clients) if (!client.retired) ageClient(state, client);
  moveTheWorld(state, catalog);
  welcomeNewcomers(state);
  archiveOldWork(state);
}

function welcomeNewcomers(state: GameState): void {
  const rng = makeRng(((Math.imul(state.seed || 1, 17) + state.date.year) >>> 0) || 1);
  const arrivals = Array.from({ length: 10 }, () => inventActor(state, rng, pick(rng, [...SCOUT_PLACES]).id, int(rng, 0, 10)));
  // Old files are dropped once nobody is using them.
  const kept = new Set(state.clients.map((client) => client.personId));
  const spare = (state.newcomers ?? []).filter((person) => !kept.has(person.id));
  const drop = new Set(spare.slice(0, Math.max(0, spare.length - 80)).map((person) => person.id));
  state.newcomers = (state.newcomers ?? []).filter((person) => !drop.has(person.id));
  state.news.unshift({
    id: `news_${++state.seq}`,
    date: { ...state.date },
    headline: `New faces of ${state.date.year}`,
    body: `${arrivals.slice(0, 4).map((person) => person.name).join(", ")} and others are looking for representation.`,
  });
}

/** Half-yearly snapshots, so the player card can show what has gone up or down. */
export function markProgress(state: GameState): void {
  const at = absWeek(state.date);
  for (const client of state.clients) {
    const marks = client.marks ?? [];
    const last = marks[marks.length - 1];
    if (last && at - last.at < 26) continue;
    client.marks = [...marks, { at, v: progressValues(client) }].slice(-2);
  }
}

export function progressValues(client: Client): Record<string, number> {
  const { stats } = client;
  return {
    Talent: stats.talent,
    Range: stats.range,
    Reputation: stats.reputation,
    "Star power": stats.starPower,
    Marketability: stats.marketability,
    Buzz: stats.buzz,
    "Film star power": client.filmStar,
    "TV star power": client.tvStar,
    "Film prestige": client.filmPrestige,
    "TV prestige": client.tvPrestige,
  };
}

/** A finished season moves the careers of the people in it, the way a release does for film. */
export function applySeasonEffects(state: GameState, project: Project, season: Season): void {
  const critic = season.criticScore ?? project.criticScore ?? 55;
  const verdict = { renewed: 4, renewed_short: 1, finale: 3, cancelled: -3, pending: 0 }[season.renewal] ?? 0;
  const swing = verdict + (critic - 62) * 0.15;
  const bound = (value: number) => Math.max(-6, Math.min(9, Math.round(value)));
  for (const member of project.cast) {
    if (member.writtenOut || !member.active) continue;
    const client = state.clients.find((row) => row.personId === member.personId);
    if (!client) continue;
    const weight = roleWeight(member.role);
    const tv = bound(swing * (0.4 + weight));
    const talent = bound((critic - 62) * 0.08 * weight);
    client.tvStar = clamp(client.tvStar + tv, 1, 99);
    client.tvPrestige = clamp(client.tvPrestige + (critic - client.tvPrestige) * 0.2, 1, 99);
    client.stats.talent = clamp(client.stats.talent + talent, 1, 99);
    client.stats.starPower = clamp(client.stats.starPower + bound(tv * weight * 0.6), 1, 99);
    client.stats.buzz = clamp(client.stats.buzz + bound(swing * (0.5 + weight)), 1, 99);
    client.statWhy.starPower = `Season ${season.number} of ${project.title}.`;
    client.statWhy.talent = `Critics gave ${project.title} ${critic}.`;
    const years = ageOn(client.birthday, state.date) ?? 40;
    const wins = awardWeight(client) * (years >= 75 ? 0.25 : years >= 65 ? 0.6 : 1);
    client.fame = fameFromStar(client.stats.starPower, wins);
    client.careerStage = careerStageFor(ageOn(client.birthday, state.date), client.stats.starPower, tv);
  }
}

/**
 * A long career piles up work nobody will open again: after eight years, films and series that never touched
 * your agency, and the award lines about them, are dropped. Anything of yours, and every franchise, stays.
 * This keeps a thirty-year save from growing without limit.
 */
export function archiveOldWork(state: GameState): void {
  const cutoff = state.date.year - 8;
  const mine = new Set(state.clients.filter((client) => client.agency === "player").map((client) => client.personId));
  const keep = (project: Project) =>
    project.release.year >= cutoff ||
    project.playerInvolved ||
    Boolean(project.franchiseId || project.franchiseStarter || project.clientDirector || project.packaged || project.backed) ||
    project.cast.some((member) => member.isPlayerClient || mine.has(member.personId)) ||
    (project.kind !== "film" && !project.ended);
  const gone = new Set(state.projects.filter((project) => !keep(project)).map((project) => project.id));
  if (gone.size === 0) return;
  state.projects = state.projects.filter((project) => !gone.has(project.id));
  state.offers = state.offers.filter((offer) => !gone.has(offer.projectId));
  state.awards = state.awards.filter((record) => record.year >= cutoff || !record.nominees.some((nominee) => gone.has(nominee.projectId)) || record.nominees.some((nominee) => nominee.personId != null && mine.has(nominee.personId)));
}
