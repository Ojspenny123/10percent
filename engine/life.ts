/** Scouts, casting calls, package deals, relationships and career plans. */
import { assignDirector, directorRate, directorRatings } from "./directing";
import { takings } from "./box-office";
import { book } from "./actions";
import { spawnFilm } from "./generate";
import { inventActor, INVENTED_FROM, SCOUT_PLACES } from "./newcomers";
import { ageOn, clamp } from "./people";
import { directorBusy, clashAt } from "./production-dates";
import { chance, int, makeRng, next, pick } from "./rng";
import { absWeek, addWeeks, cmpDate, formatDate, scheduleConflict, shootEnd } from "./schedule";
import { tickPartners } from "./partners";
import { pushOffer } from "./turn";
import type { ActionResult, BudgetTier, CastingCall, Catalog, Client, GameState, GoalKind, Offer, Project, RoleType } from "./types";

function refuse(state: GameState, message: string): ActionResult {
  return { state, ok: false, message };
}

function done(state: GameState, message: string, href?: string): ActionResult {
  return { state, ok: true, message, href };
}

function tell(state: GameState, title: string, body: string, href: string): void {
  state.inbox.unshift({ id: `in_${++state.seq}`, date: { ...state.date }, kind: "system", title, body, href, read: false, resolved: false });
}

function dice(state: GameState, salt: number) {
  return makeRng(((Math.imul(state.seed || 1, 31) + absWeek(state.date) * 1009 + salt) >>> 0) || 1);
}

const roster = (state: GameState) => state.clients.filter((client) => client.agency === "player" && client.contract);

// ---- Scouting network ----

export function sendScout(input: GameState, placeId: string): ActionResult {
  const state = structuredClone(input);
  const place = SCOUT_PLACES.find((row) => row.id === placeId);
  if (!place) return refuse(input, "Pick somewhere to send them.");
  const out = state.scouts ?? [];
  if (out.length >= 2) return refuse(input, "Both scouts are already away.");
  if (out.some((row) => row.place === place.id)) return refuse(input, "A scout is already there.");
  if (state.agency.cash < place.cost) return refuse(input, "Cash does not cover the trip.");
  book(state, -place.cost, `Scouting trip · ${place.name}`, "overhead");
  const due = addWeeks(state.date, 6);
  state.scouts = [...out, { place: place.id, due }];
  return done(state, `A scout is off to ${place.name}. They report back around ${formatDate(due)}.`, "/scouts");
}

function scoutsReport(state: GameState): void {
  const back = (state.scouts ?? []).filter((row) => cmpDate(row.due, state.date) <= 0);
  if (!back.length) return;
  state.scouts = (state.scouts ?? []).filter((row) => cmpDate(row.due, state.date) > 0);
  for (const trip of back) {
    const place = SCOUT_PLACES.find((row) => row.id === trip.place)!;
    const rng = dice(state, trip.place.length * 77 + trip.place.charCodeAt(0));
    const found = [0, 1, 2].map(() => inventActor(state, rng, place.id, int(rng, 4, 20)));
    state.scoutFinds = [...found.map((person) => ({ personId: person.id, place: place.name, date: { ...state.date }, ...(trip.by ? { by: trip.by } : {}) })), ...(state.scoutFinds ?? [])].slice(0, 30);
    tell(state, `Your scout is back from ${place.name}`, `${found.map((person) => person.name).join(", ")} are worth a look.`, "/scouts");
  }
}

// ---- Pitching for roles ----

const BAR: Record<BudgetTier, number> = { "micro-indie": 18, indie: 30, mid: 48, studio: 64, tentpole: 78 };
const CALL_GENRES = ["Drama", "Comedy", "Action", "Thriller", "Horror", "Romance", "Sci-Fi", "Crime"];

function refreshCalls(state: GameState): void {
  if (state.castingCalls && absWeek(state.date) % 4 !== 0) return;
  const rng = dice(state, 41);
  const tiers: BudgetTier[] = ["micro-indie", "indie", "indie", "mid", "mid", "studio", "tentpole"];
  state.castingCalls = [0, 1, 2, 3, 4].map((index): CastingCall => ({
    id: `call_${absWeek(state.date)}_${index}`,
    genre: pick(rng, CALL_GENRES),
    tier: index === 0 ? "micro-indie" : pick(rng, tiers),
    role: pick(rng, ["Lead", "Lead", "Co-lead", "Supporting"] as RoleType[]),
    closes: addWeeks(state.date, 4),
  }));
}

/** The chance, out of 100, that a pitch lands. */
export function pitchOdds(state: GameState, client: Client, call: CastingCall): number {
  const weight = call.role === "Lead" ? 0 : call.role === "Co-lead" ? 6 : 16;
  const fit = client.preferredGenres.includes(call.genre) ? 12 : 0;
  const standing = (client.stats.starPower + client.stats.talent) / 2;
  return clamp(Math.round(45 + (standing - BAR[call.tier]) * 1.1 + weight + fit + state.agency.reputation * 0.15), 3, 90);
}

export function pitchedRecently(state: GameState, personId: number): boolean {
  const at = state.pitched?.[personId];
  return at != null && absWeek(state.date) - at < 4;
}

export function pitchRole(input: GameState, catalog: Catalog, callId: string, personId: number): ActionResult {
  const state = structuredClone(input);
  const call = state.castingCalls?.find((row) => row.id === callId);
  if (!call) return refuse(input, "That casting call has closed.");
  const client = roster(state).find((row) => row.personId === personId);
  if (!client) return refuse(input, "Pick one of your clients.");
  if (pitchedRecently(state, personId)) return refuse(input, `You pitched ${client.name} recently. Give it a few weeks.`);
  state.pitched = { ...(state.pitched ?? {}), [personId]: absWeek(state.date) };
  const rng = dice(state, personId % 9973);
  if (next(rng) * 100 >= pitchOdds(state, client, call)) return done(state, `They passed on ${client.name} this time.`, "/pitch");
  const saved = state.rng;
  state.rng = rng;
  const billing = call.role === "Lead" ? 1 : call.role === "Co-lead" ? 2 : 3;
  const taken = new Set(state.clients.filter((row) => row.agency === "player").map((row) => row.personId));
  const project = spawnFilm(state, catalog, { genre: call.genre, forceTier: call.tier, openFor: { client, role: call.role, billing }, excludePeople: taken });
  const before = state.offers.length;
  const clash = project ? scheduleConflict(state, personId, project.prepStart, shootEnd(project), project.id) : null;
  if (project && !clash) pushOffer(state, project, client, call.role, billing);
  else if (project) state.projects = state.projects.filter((row) => row.id !== project.id);
  state.rng = saved;
  if (state.offers.length === before) return done(state, `They liked ${client.name}, but the dates do not work.`, "/pitch");
  state.castingCalls = state.castingCalls!.filter((row) => row.id !== callId);
  const offer = state.offers[0]!;
  return done(state, `The pitch landed. ${client.name} has an offer for ${project!.title}.`, `/offers?offer=${offer.id}`);
}

// ---- Package deals ----

/** Your directors who could join this offer's project. */
export function packageDirectors(state: GameState, offer: Offer): Client[] {
  const project = state.projects.find((row) => row.id === offer.projectId);
  if (!project || project.kind !== "film" || project.packaged || project.packageTried || offer.status !== "pending") return [];
  return roster(state).filter((client) => {
    if (client.personId === offer.personId) return false;
    if (client.primaryFocus === "Actor" && (client.directingAptitude ?? 0) < 60) return false;
    if (clashAt(directorBusy(state, client.personId), absWeek(project.shootStart), project.shootWeeks)) return false;
    return !scheduleConflict(state, client.personId, project.prepStart, shootEnd(project), project.id);
  });
}

export function packageOdds(state: GameState, director: Client): number {
  return clamp(Math.round(30 + state.agency.reputation * 0.4 + ((director.directingAptitude ?? 40) - 50) * 0.6), 10, 90);
}

export function packageOffer(input: GameState, offerId: string, directorId: number): ActionResult {
  const state = structuredClone(input);
  const offer = state.offers.find((row) => row.id === offerId);
  const director = offer ? packageDirectors(state, offer).find((row) => row.personId === directorId) : undefined;
  if (!offer || !director) return refuse(input, "That package is no longer possible.");
  const project = state.projects.find((row) => row.id === offer.projectId)!;
  project.packageTried = true;
  const rng = dice(state, directorId % 9973);
  if (next(rng) * 100 >= packageOdds(state, director)) return done(state, `${offer.studio} kept their own director.`, `/offers?offer=${offerId}`);
  project.directorId = director.personId;
  project.directorName = director.name;
  project.directorAcclaim = director.directorAcclaim ?? director.directingAptitude ?? project.directorAcclaim;
  project.directorPull = director.directorPull ?? director.filmStar;
  project.packaged = { directorId: director.personId, fee: Math.round((project.budget * 0.03) / 1000) * 1000, paid: false };
  offer.fee = Math.round((offer.fee * 1.08) / 1000) * 1000;
  offer.walkAwayFee = Math.max(offer.walkAwayFee, Math.round(offer.fee * 1.1));
  return done(state, `${offer.studio} took the package. ${director.name} directs, the fee is up 8%, and a packaging fee follows when you sign.`, `/offers?offer=${offerId}`);
}

/** Called when the actor's side of a packaged film is signed. */
export function settlePackage(state: GameState, project: Project): void {
  const deal = project.packaged;
  if (!deal || deal.paid) return;
  deal.paid = true;
  book(state, deal.fee, `Packaging fee · ${project.directorName} · ${project.title}`, "film");
  const director = state.clients.find((row) => row.personId === deal.directorId && row.agency === "player");
  if (director) assignDirector(state, project, director, directorRate(project.budgetTier, directorRatings(director).acclaim));
}

// ---- Relationships ----

export type BondKind = "friends" | "rivals" | "couple";

export function bondsFor(state: GameState, personId: number): { otherId: number; name: string; kind: BondKind }[] {
  return (state.bonds ?? []).flatMap((bond) => (bond.a === personId ? [{ otherId: bond.b, name: bond.bName, kind: bond.kind }] : bond.b === personId ? [{ otherId: bond.a, name: bond.aName, kind: bond.kind }] : []));
}

/** People on this project your client already has history with. */
export function historyOn(state: GameState, personId: number, project: Project) {
  const cast = new Set(project.cast.map((member) => member.personId));
  return bondsFor(state, personId).filter((bond) => cast.has(bond.otherId));
}

/** Signing up next to a friend lifts them; next to a rival sours it. */
export function feelAboutCast(state: GameState, client: Client, project: Project): void {
  const history = historyOn(state, client.personId, project);
  if (history.some((bond) => bond.kind === "rivals")) {
    client.mood = "Uneasy";
    client.loyalty = clamp(client.loyalty - 3, 1, 99);
  } else if (history.length) {
    client.loyalty = clamp(client.loyalty + 3, 1, 99);
  }
}

function formBonds(state: GameState): void {
  const mine = new Set(roster(state).map((client) => client.personId));
  for (const project of state.projects) {
    if (project.kind !== "film" || project.cancelled || project.historical) continue;
    if (cmpDate(addWeeks(project.shootStart, project.shootWeeks), state.date) !== 0) continue;
    const cast = project.cast.filter((member) => member.active && !member.writtenOut).slice(0, 4);
    for (let i = 0; i < cast.length; i++) {
      for (let j = i + 1; j < cast.length; j++) {
        const [a, b] = [cast[i]!, cast[j]!];
        if (!mine.has(a.personId) && !mine.has(b.personId)) continue;
        if (state.bonds?.some((bond) => (bond.a === a.personId && bond.b === b.personId) || (bond.a === b.personId && bond.b === a.personId))) continue;
        const rng = dice(state, (a.personId + b.personId) % 99991);
        if (!chance(rng, 0.25)) continue;
        // Romances are only ever written between invented actors, never real people.
        const invented = a.personId >= INVENTED_FROM && b.personId >= INVENTED_FROM;
        const adults = [a, b].every((member) => (ageOn(state.clients.find((row) => row.personId === member.personId)?.birthday ?? null, state.date) ?? 0) >= 18);
        const roll = next(rng);
        const kind: BondKind = invented && adults && roll > 0.7 ? "couple" : roll < 0.35 ? "rivals" : "friends";
        state.bonds = [{ a: a.personId, b: b.personId, aName: a.name, bName: b.name, kind, since: { ...state.date } }, ...(state.bonds ?? [])].slice(0, 80);
        const who = mine.has(a.personId) ? a : b;
        const word = kind === "rivals" ? "fell out with" : kind === "couple" ? "is seeing" : "became friends with";
        tell(state, `${who.name} ${word} ${who === a ? b.name : a.name}`, `It happened on the set of ${project.title}.`, `/actors/${who.personId}`);
      }
    }
  }
}

// ---- Career plans ----

export const CAREER_GOALS: Record<GoalKind, { label: string; target: string }> = {
  awards: { label: "Win a major award", target: "Win any award." },
  box_office: { label: "Carry a box-office hit", target: "A film that takes $200M or more." },
  prestige: { label: "Be taken seriously", target: "A job that critics score 78 or higher." },
  tv: { label: "Become a TV name", target: "TV star power of 65 or more." },
  franchise: { label: "Lock down a franchise", target: "Sign on to a franchise." },
};

export function setGoal(input: GameState, personId: number, kind: GoalKind): ActionResult {
  const state = structuredClone(input);
  const client = roster(state).find((row) => row.personId === personId);
  if (!client || !CAREER_GOALS[kind]) return refuse(input, "Pick a plan for one of your clients.");
  if (client.goal && !client.goal.done && client.goal.kind === kind) return refuse(input, "That is already the plan.");
  client.goal = { kind, since: { ...state.date } };
  if (kind === "awards" || kind === "prestige") client.nextPreference = "prestige";
  if (kind === "box_office" || kind === "franchise") client.nextPreference = "commercial";
  client.loyalty = clamp(client.loyalty + 2, 1, 99);
  return done(state, `${client.name}'s plan: ${CAREER_GOALS[kind].label.toLowerCase()}.`, `/actors/${personId}`);
}

function goalMet(state: GameState, client: Client): boolean {
  const goal = client.goal!;
  const since = absWeek(goal.since);
  const mine = state.projects.filter((project) => !project.cancelled && absWeek(project.release) >= since && project.cast.some((member) => member.personId === client.personId && !member.writtenOut));
  switch (goal.kind) {
    case "awards":
      return client.awards.some((award) => award.result === "won" && award.year >= goal.since.year);
    case "box_office":
      return mine.some((project) => project.kind === "film" && takings(project, state.date).total >= 200_000_000);
    case "prestige":
      return mine.some((project) => (project.criticScore ?? 0) >= 78 && absWeek(project.release) <= absWeek(state.date));
    case "tv":
      return client.tvStar >= 65;
    case "franchise":
      return client.franchises.length > 0;
  }
}

function checkGoals(state: GameState): void {
  for (const client of roster(state)) {
    if (!client.goal || client.goal.done || !goalMet(state, client)) continue;
    client.goal.done = { ...state.date };
    client.loyalty = clamp(client.loyalty + 15, 1, 99);
    client.mood = "Thrilled";
    state.agency.reputation = clamp(state.agency.reputation + 2, 1, 99);
    tell(state, `${client.name} reached their goal`, `${CAREER_GOALS[client.goal.kind].label}. They will not forget who got them there.`, `/actors/${client.personId}`);
  }
}

export function tickLife(state: GameState): void {
  scoutsReport(state);
  tickPartners(state);
  refreshCalls(state);
  formBonds(state);
  checkGoals(state);
}
