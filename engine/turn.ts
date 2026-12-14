import { tickOwnShows } from "./own-tv";
import { fitAroundContracts, underContract } from "./series-contracts";
import { logDecision } from "./decisions";
import { settleBacking } from "./backing";
import { offerDirectingJobs, offerDirectorPitches, settleDirector, upgradeOldDebuts } from "./directing";
import { tickLife } from "./life";
import { onBreak, tickBreaks } from "./breaks";
import { directingShare } from "./focus";
import { carryOver, firstOutingFor, franchiseOf, franchiseFilms, franchiseTitle } from "./franchise-continuity";
import { FRANCHISE_ANSWER_WEEKS, awaitingFranchise, franchiseRead, passReason, tiedToFranchise } from "./franchise-meetings";
import { tickRecords } from "./records";
import { closeRuns } from "./box-office";
import { logRoom, tickRooms } from "./rooms";
import { applySeasonEffects, livingCatalog, markProgress, newYearForPeople } from "./careers";
import { acceptOffer, applyEventChoice, book, bumpRep, closeApproachInbox, closeInbox, declineOffer, pushApproach, resolveBrand, tierBias } from "./actions";
import {
  buildBlocks,
  dealBlurb,
  episodeQuote,
  inPilotSeason,
  migrateCareer,
  offerKindBias,
  pickDeal,
  seriesPremium,
  sideRng,
} from "./career";
import {
  applyStay,
  considerFranchise,
  offerSalt,
  payCancellation,
  payReleaseExtras,
  payShootCommissions,
  renewalMove,
  renewalQuote,
  resolvePilotDecisions,
} from "./deals";
import { festivalPrize, tickAwards } from "./awards";
import { festivalScore, premiereEffects } from "./festivals";
import { BRANDS, CEREMONIES, GENRES, JOB_EVENT_TYPES, STAFF_INFO, STREAMERS } from "./constants";
import { offerWritingJobs, settleWriting, tickWriters } from "./writers";
import { headline, scriptNote } from "./copy";
import {
  genreTotal,
  livingActors,
  nextId,
  roleForClient,
  spawnFilm,
  spawnSeries,
  tierForClient,
} from "./generate";
import { quotePackage, canNegotiatePoints } from "./money";
import { advanceMoney, applySleeper, resolveInsolvency, scheduleTalentPay } from "./productions";
import { cityOf, blocksStudioOffer, markInformationalRead, openDecisions, tickV7, agentVerdict, agentHandles, resolveTalk, hasUpgrade } from "./v7";
import { sameCountry } from "./rivals";
import { agencyTier, ageOn, clamp, clientFromCatalog, expectedFee, isEligible, traitHints } from "./people";
import { chance, float, int, pick, weightedPick } from "./rng";
import {
  absWeek,
  addWeeks,
  cmpDate,
  formatDate,
  firstFreeStart,
  sameDate,
  scheduleConflict,
  shootEnd,
  weeksUntilNextEvent,
} from "./schedule";
import {
  airingDone,
  applyReleaseVerdict,
  applyWrapVerdict,
  decideRenewal,
  decayBuzz,
  pushEpisode,
  scoreFilm,
  shouldWriteOut,
  snapshotHistory,
  startNextSeason,
  updatePeopleForRelease,
} from "./results";
import type {
  Rival,
  CastMember,
  Catalog,
  Client,
  GameState,
  Offer,
  Project,
  RoleType,
  Season,
  FranchiseFilm,
  FranchiseLock,
} from "./types";

/** continueRecap adds these weeks to the summary already on the state. */
export type AdvanceOptions = { stopOnEvent?: boolean; autoResolveEvents?: boolean; continueRecap?: boolean };

export function advanceWeeks(
  input: GameState,
  catalog: Catalog,
  weeks: number,
  options: AdvanceOptions = {},
): { state: GameState; message: string } {
  const state = structuredClone(input);
  let recap = options.continueRecap ? state.recap : undefined;
  const max = Math.max(1, Math.min(52, Math.round(weeks)));
  let stepped = 0;
  let note = "";
  for (let i = 0; i < max; i++) {
    const before = { date: { ...state.date }, cash: state.agency.cash, offers: new Set(state.offers.map((offer) => offer.id)), moods: new Map(state.clients.map((client) => [client.personId, client.mood])) };
    const paused = stepWeek(state, livingCatalog(state, catalog), options);
    recap = joinRecaps(recap, recapSince(state, before));
    stepped += 1;
    if (paused && options.stopOnEvent) {
      note = "Paused for a decision in the inbox.";
      break;
    }
    // A longer skip stops on a night your side is up, so it can be watched.
    const night = state.nights?.find((n) => n.yours && n.year === state.date.year && n.week === state.date.week);
    if (night && options.stopOnEvent) {
      note = `${formatDate(state.date)}: it is ${night.name} night.`;
      break;
    }
  }
  state.recap = recap;
  return {
    state,
    message: note || `Advanced ${stepped} week${stepped === 1 ? "" : "s"} to ${formatDate(state.date)}.`,
  };
}

function joinRecaps(earlier: GameState["recap"], later: NonNullable<GameState["recap"]>): NonNullable<GameState["recap"]> {
  if (!earlier) return later;
  const moods = new Map(earlier.moods.map((row) => [row.personId, row]));
  for (const row of later.moods) moods.set(row.personId, { ...row, from: moods.get(row.personId)?.from ?? row.from });
  return {
    from: earlier.from,
    to: later.to,
    money: earlier.money + later.money,
    releases: [...earlier.releases, ...later.releases],
    moods: [...moods.values()].filter((row) => row.from !== row.to),
    newOffers: earlier.newOffers + later.newOffers,
  };
}

function recapSince(state: GameState, before: { date: GameState["date"]; cash: number; offers: Set<string>; moods: Map<number, string> }): NonNullable<GameState["recap"]> {
  const from = absWeek(before.date);
  const to = absWeek(state.date);
  const releases = state.projects
    .filter((project) => project.kind === "film" && project.playerInvolved && project.profitLabel && absWeek(project.release) > from && absWeek(project.release) <= to)
    .map((project) => ({ projectId: project.id, title: project.title, result: project.profitLabel!, gross: Math.round(project.openingWeekend ?? 0) }));
  const moods = state.clients
    .filter((client) => client.agency === "player" && before.moods.has(client.personId) && before.moods.get(client.personId) !== client.mood)
    .map((client) => ({ personId: client.personId, name: client.name, from: before.moods.get(client.personId)!, to: client.mood }));
  const newOffers = state.offers.filter((offer) => offer.status === "pending" && !before.offers.has(offer.id)).length;
  return { from: before.date, to: { ...state.date }, money: state.agency.cash - before.cash, releases, moods, newOffers };
}

export function advanceUntilEvent(input: GameState, catalog: Catalog): { state: GameState; message: string } {
  const horizon = weeksUntilNextEvent(input);
  return advanceWeeks(input, catalog, horizon, { stopOnEvent: true, autoResolveEvents: false });
}

function stepWeek(state: GameState, catalog: Catalog, options: AdvanceOptions): boolean {
  state.date = addWeeks(state.date, 1);
  state.lastTurn = [];
  if (state.date.week === 1) shiftTrends(state);
  newYearForPeople(state, catalog);
  decayBuzz(state);
  const scout = state.agency.staff.find((member) => member.role === "scout")?.level ?? 0;
  if (scout > 0) {
    for (const client of state.clients) {
      if (client.agency !== "player") continue;
      const hints = traitHints(client.traits);
      while (client.revealedHints.length < Math.min(scout, hints.length)) {
        const hint = hints.find((item) => !client.revealedHints.includes(item));
        if (!hint) break;
        client.revealedHints.push(hint);
      }
    }
  }
  upgradeOldDebuts(state, catalog);
  payOverhead(state);
  advanceMoney(state);
  payShootCommissions(state);
  resolvePilotDecisions(state);
  resolveWraps(state);
  resolveReleases(state, catalog);
  resolveSeries(state);
  tickOwnShows(state);
  expirePaperwork(state);
  resolveFestivals(state, catalog);
  tickAwards(state, catalog);
  generateWorld(state, catalog);
  generateOffers(state, catalog);
  offerDirectingJobs(state, catalog);
  offerDirectorPitches(state, catalog);
  tickWriters(state);
  offerWritingJobs(state);
  generateInbound(state, catalog);
  generateBrands(state);
  offerRegional(state, catalog);
  rivalAct(state, catalog);
  const paused = maybeEvent(state, options);
  writeNews(state);
  snapshotHistory(state);
  markProgress(state);
  tickRooms(state, catalog);
  tickLife(state);
  tickBreaks(state);
  fadeReputation(state);
  closeRuns(state);
  tickRecords(state);
  trim(state);
  tickV7(state, catalog, Boolean(options.autoResolveEvents));
  if (!options.autoResolveEvents) settleWithAgents(state, catalog);
  markInformationalRead(state);
  state.lastAutosave = { ...state.date };
  migrateCareer(state);
  resolveInsolvency(state);
  state.agency.tier = agencyTier(state.agency.reputation);
  if (!options.autoResolveEvents && openDecisions(state).length > 0) return true;
  return paused && state.events.some((e) => !e.resolved && e.choices?.length && !JOB_EVENT_TYPES.includes(e.type));
}

/** What an agent does with each kind of trouble. Nothing here spends the agency's money. */
const AGENT_EVENT_CHOICE: Record<string, string> = {
  scandal: "spin", injury: "delay", feud: "mediate", strike: "support_strike", leave: "grant_leave", indie: "pass_indie",
  franchise: "caution_franchise", viral: "stay_quiet", director: "back_actor", delay: "accept_delay", poach: "persuade",
  burnout: "rest", breakdown: "clear_calendar", comeback: "reinvent_tv",
};

function settleEventsWithAgents(state: GameState, catalog: Catalog, note: (text: string) => void): void {
  for (const event of [...state.events]) {
    if (event.resolved || !event.choices?.length || !event.personId) continue;
    const choice = AGENT_EVENT_CHOICE[event.type];
    if (!choice || !event.choices.some((c) => c.id === choice)) continue;
    const client = state.clients.find((c) => c.personId === event.personId && c.agency === "player");
    const agent = client?.agentId ? state.agents?.find((a) => a.id === client.agentId) : undefined;
    // "Decides everything" takes the lot. "Big or close calls" keeps the franchise talks and the unhappy clients for you.
    if (!client || !agent || agent.autonomy === "important") continue;
    if (agent.autonomy === "threshold" && (event.type === "franchise" || event.type === "poach" || event.type === "breakdown" || client.loyalty < 42)) continue;
    const label = event.choices.find((c) => c.id === choice)!.label;
    const result = applyEventChoice(state, event.id, choice, catalog);
    if (result.ok) note(`${agent.name} handled "${event.title}" for ${client.name}: ${label.toLowerCase()}.`);
  }
}

function settleWithAgents(state: GameState, catalog: Catalog): void {
  const note = (text: string) => {
    state.agentNotes ??= [];
    state.agentNotes.unshift({ date: { ...state.date }, text });
  };
  settleEventsWithAgents(state, catalog, note);
  // Best-paid first, so a clash costs the lesser job.
  const pending = state.offers.filter((offer) => offer.status === "pending").sort((x, y) => y.fee - x.fee);
  for (const offer of pending) {
    const { plan, why } = agentVerdict(state, offer);
    if (plan === "escalate") continue;
    const client = state.clients.find((row) => row.personId === offer.personId)!;
    const agent = state.agents!.find((row) => row.id === client.agentId)!;
    const title = state.projects.find((row) => row.id === offer.projectId)?.title ?? "a project";
    const asked = offer.fee;
    // A good negotiator gets a bit more before signing a film, up to what the studio would walk at.
    if (plan === "accept" && (offer.pay ?? "flat") === "flat") {
      state.offers.find((row) => row.id === offer.id)!.fee = Math.max(asked, Math.min(offer.walkAwayFee, Math.round((asked * (1 + agent.negotiation / 1000)) / 1000) * 1000));
    }
    let result = plan === "accept" ? acceptOffer(state, offer.id, true) : declineOffer(state, offer.id);
    let text = "";
    if (result.ok && plan === "accept") {
      const taken = result.state.offers.find((row) => row.id === offer.id)!;
      text = taken.status === "accepted"
        ? `${agent.name} took ${title} for ${client.name} at $${taken.fee.toLocaleString("en-US")}${taken.fee > asked ? `, up from $${asked.toLocaleString("en-US")}` : ""}: ${why}.`
        : `${agent.name} put ${title} to ${client.name}, who said no.`;
    } else if (result.ok) {
      text = `${agent.name} turned down ${title} for ${client.name}: ${why}.`;
    } else if (plan === "accept") {
      // They wanted it but it cannot be taken, so they close it off.
      const reason = result.message;
      result = declineOffer(state, offer.id);
      text = `${agent.name} could not take ${title} for ${client.name}. ${reason}`;
    }
    if (!result.ok) continue;
    copyState(state, result.state);
    note(text);
  }
  // Brand deals: agents take them, subject to the same fee threshold rule.
  for (const deal of [...state.brandDeals]) {
    if (deal.status !== "offered") continue;
    if (!agentHandles(state, deal.personId, deal.fee)) continue;
    const result = resolveBrand(state, deal.id, true);
    if (!result.ok) continue;
    copyState(state, result.state);
    note(result.message);
  }
  // Talk show invites: agents accept them unless the client is blocked.
  for (const invite of [...(state.talkInvites ?? [])]) {
    if (invite.status !== "pending") continue;
    if (!agentHandles(state, invite.personId, 0)) continue;
    const result = resolveTalk(state, invite.id, true);
    if (!result.ok) {
      resolveTalk(state, invite.id, false);
    }
    closeInbox(state, invite.id);
    note(result.ok ? result.message : "Passed on a talk show invite (client not free).");
  }
}

function copyState(live: GameState, next: GameState): void {
  for (const key of Object.keys(next) as (keyof GameState)[]) {
    (live as unknown as Record<string, unknown>)[key] = next[key];
  }
}

function offerRegional(state: GameState, catalog: Catalog): void {
  const city = cityOf(state);
  if (city.hub === "major") return;
  const saved = state.rng;
  state.rng = sideRng(state, 8800 + state.date.year * 52 + state.date.week);
  try {
    if (!chance(state.rng, city.hub === "secondary" ? 0.18 : 0.28)) return;
    const clients = state.clients.filter((client) => client.agency === "player" && client.contract && !onBreak(state, client.personId));
    if (!clients.length) return;
    createPlayerOffer(state, catalog, pick(state.rng, clients), "film", true);
  } finally {
    state.rng = saved;
  }
}

/** A genre catches fire or goes stale for a few years. The buyers keep paying for it, then the cycle turns. */
function turnFashions(state: GameState): void {
  const rng = state.rng;
  const year = state.date.year;
  const before = state.fashions ?? [];
  const over = before.filter((f) => f.until < year);
  let fashions = before.filter((f) => f.until >= year);
  for (const f of over) {
    state.news.unshift({ id: `news_${++state.seq}`, date: { ...state.date }, headline: f.dir > 0 ? `${f.genre} has had its run` : `${f.genre} is getting a second look`, body: f.dir > 0 ? `Buyers have moved on. Expect fewer ${f.genre.toLowerCase()} offers.` : `After a few cold years, studios are asking about ${f.genre.toLowerCase()} again.` });
  }
  if (fashions.length < 2 && chance(rng, 0.7)) {
    const free = GENRES.filter((g) => !fashions.some((f) => f.genre === g));
    const genre = pick(rng, free);
    const dir: 1 | -1 = chance(rng, 0.55) ? 1 : -1;
    const fashion = { genre, dir, from: year, until: year + int(rng, 2, 4) };
    fashions = [...fashions, fashion];
    state.news.unshift({ id: `news_${++state.seq}`, date: { ...state.date }, headline: dir > 0 ? `${genre} is the genre of the moment` : `${genre} has gone cold`, body: dir > 0 ? `Studios are chasing ${genre.toLowerCase()}. It should hold for a couple of years.` : `Buyers are tired of ${genre.toLowerCase()}. Pitch it carefully.` });
  }
  state.fashions = fashions;
}

function shiftTrends(state: GameState): void {
  const rng = state.rng;
  turnFashions(state);
  for (const genre of GENRES) {
    const current = state.genreTrends[genre] ?? 1;
    const lean = (state.fashions ?? []).find((f) => f.genre === genre)?.dir ?? 0;
    let value = current * 0.82 + 0.18 + float(rng, -0.08, 0.08) + lean * 0.09;
    if (genre === "Horror") value = Math.max(0.96, value);
    if (genre === "Superhero" && chance(rng, 0.35)) value = Math.min(value, 0.92);
    state.genreTrends[genre] = Math.round(Math.max(0.72, Math.min(1.35, value)) * 100) / 100;
  }
  for (const client of state.clients) {
    for (const studio of Object.keys(client.studioHeat ?? {})) {
      client.studioHeat[studio] = Math.max(0, (client.studioHeat[studio] ?? 0) - 1);
    }
  }
  state.lastTurn.push("Genre trends shifted for the new year.");
}

function payOverhead(state: GameState): void {
  if ((state.date.week - 1) % 4 !== 0) return;
  let salaries = 0;
  for (const member of state.agency.staff) {
    salaries += STAFF_INFO[member.role].weekly * member.level * 4;
  }
  const total = state.agency.rent + salaries;
  book(state, -total, "Monthly rent and salaries", "overhead");
  state.lastTurn.push(`Overhead ${total.toLocaleString("en-US")} left the account.`);
}

function resolveWraps(state: GameState): void {
  for (const project of state.projects) {
    if (project.cancelled || project.historical) continue;
    if (project.kind === "film") {
      const wrap = addWeeks(project.shootStart, project.shootWeeks);
      if (sameDate(wrap, state.date)) applyWrapVerdict(state, project, "wrap");
    } else {
      for (const season of project.seasons) {
        const wrap = addWeeks(season.shootStart, season.shootWeeks);
        if (sameDate(wrap, state.date)) applyWrapVerdict(state, project, "season");
      }
    }
  }
}

function resolveReleases(state: GameState, catalog: Catalog): void {
  for (const project of state.projects) {
    if (project.kind !== "film" || project.cancelled || project.ended || project.historical) continue;
    if (!sameDate(project.release, state.date)) continue;
    if (project.openRole) project.openRole = null;
    if (project.cast.length === 0) {
      project.cancelled = true;
      continue;
    }
    scoreFilm(state, project);
    applySleeper(state, project);
    updatePeopleForRelease(state, project);
    payReleaseExtras(state, project);
    scheduleTalentPay(state, project);
    considerFranchise(state, project);
    applyReleaseVerdict(state, project);
    settleDirector(state, project);
    settleWriting(state, project);
    settleBacking(state, project);
    const opening = project.openingWeekend ?? 0;
    state.news.unshift({
      id: `news_${++state.seq}`,
      date: { ...state.date },
      headline: headline(state.rng, "release", project.title),
      body: `${project.title} opens to ${Math.round(opening).toLocaleString("en-US")} at home. Critics: ${project.criticScore}.`,
    });
    state.lastTurn.push(`${project.title} is in cinemas.`);
    maybeSequel(state, catalog, project);
  }
}

function maybeSequel(state: GameState, catalog: Catalog, project: Project): void {
  // A franchise already books its own sequels.
  if (project.franchiseStarter) return;
  if (state.productions?.some((row) => row.projectId === project.id)) return;
  if (project.profitLabel !== "hit" && project.profitLabel !== "blockbuster") return;
  // No limit on how long a series runs, but after the third each one has to earn the next.
  const odds = project.sequelNumber < 3 ? 0.55 : project.profitLabel === "blockbuster" ? 0.45 : 0.25;
  if (!project.playerInvolved || !chance(state.rng, odds)) return;
  const member = project.cast.find((c) => c.isPlayerClient && c.active && !c.writtenOut && (c.role === "Lead" || c.role === "Co-lead"));
  if (!member) return;
  const client = state.clients.find((c) => c.personId === member.personId && c.agency === "player");
  if (!client) return;
  // A signed franchise books its own sequels.
  if (client.franchises.some((lock) => lock.id === franchiseOf(project))) return;
  const first = firstOutingFor(state, franchiseOf(project), client.personId);
  const series = franchiseFilms(state, franchiseOf(project))[0]?.title ?? project.title;
  const title = franchiseTitle(state, series, project.genres[0]!, 600 + client.personId + int(state.rng, 0, 4));
  const sequel = spawnFilm(state, catalog, {
    genre: project.genres[0],
    sequelTitle: title,
    franchiseId: project.franchiseId ?? project.id,
    sequelNumber: project.sequelNumber + 1,
    forceTier: project.budgetTier,
    openFor: { client, role: member.role, billing: member.billing },
    excludePeople: new Set(playerIds(state)),
  });
  if (!sequel) return;
  if (scheduleConflict(state, client.personId, sequel.prepStart, shootEnd(sequel), sequel.id)) {
    dropProject(state, sequel);
    return;
  }
  if (first) carryOver(state, sequel, first.project, client.personId, new Set(livingActors(catalog, sequel.shootStart).map((actor) => actor.id)));
  pushOffer(state, sequel, client, member.role, member.billing);
  const offer = state.offers.find((row) => row.projectId === sequel.id);
  if (offer) offer.feeWhy = `Follow-up to ${project.title}.`;
  state.lastTurn.push(`Sequel offer: ${title}, following ${project.title}, for ${client.name}.`);
}

/** Franchise holds are pencilled in, so they move when a returning season needs the dates. */
export function moveFranchiseHolds(state: GameState, personId: number, season: Season): void {
  const start = absWeek(season.prepStart);
  const end = absWeek(season.shootStart) + Math.max(1, season.shootWeeks) - 1;
  const inTheWay = state.holds.filter((hold) => hold.personId === personId && hold.kind === "franchise" && absWeek(hold.start) <= end && absWeek(hold.end) >= start);
  for (const hold of inTheWay) {
    const length = absWeek(hold.end) - absWeek(hold.start);
    state.holds = state.holds.filter((row) => row.id !== hold.id);
    const moved = firstFreeStart(state, personId, addWeeks(season.shootStart, Math.max(1, season.shootWeeks)), length);
    state.holds.push({ ...hold, start: moved, end: addWeeks(moved, length) });
    const client = state.clients.find((row) => row.personId === personId);
    for (const lock of client?.franchises ?? []) {
      for (const film of lock.films) if (hold.projectId === `fr_${lock.id}_${film.number}`) film.prep = moved;
    }
    if (client?.agency === "player") inbox(state, "system", `${client.name}'s franchise dates moved`, `${hold.reason} now starts ${formatDate(moved)} so the series can go ahead.`, `/actors/${personId}?tab=calendar`);
  }
}

function resolveSeries(state: GameState): void {
  for (const project of state.projects) {
    if (project.kind !== "series" || project.cancelled) continue;
    if (project.pilot && project.pilot.status !== "picked_up") continue;
    const season = project.seasons[project.seasons.length - 1];
    if (!season || season.renewal === "cancelled") continue;
    const premiereAbs = season.premiere.year * 52 + (season.premiere.week - 1);
    const now = state.date.year * 52 + (state.date.week - 1);
    if (now < premiereAbs) continue;
    if (season.episodesAired < season.episodes) {
      if (season.schedule === "binge" && now === premiereAbs) {
        while (season.episodesAired < season.episodes) pushEpisode(state, project, season);
      } else if (season.schedule === "weekly") {
        pushEpisode(state, project, season);
      }
    }
    if (!airingDone(season, now) || season.renewal !== "pending") continue;
    if (season.schedule === "weekly" && now < premiereAbs + season.episodes) continue;
    const strategy = STREAMERS.find((s) => s.name === project.network)?.strategy ?? 0;
    const outcome = decideRenewal({
      format: project.format,
      viewership: season.viewership,
      critic: season.criticScore ?? project.criticScore ?? 55,
      budget: project.budget,
      strategy,
      rng: state.rng,
    });
    season.renewal = outcome;
    applySeasonEffects(state, project, season);
    settleBacking(state, project);
    project.phase = outcome === "cancelled" ? "ended" : "hiatus";
    const avg = season.viewership.reduce((s, n) => s + n, 0) / Math.max(1, season.viewership.length);
    state.news.unshift({
      id: `news_${++state.seq}`,
      date: { ...state.date },
      headline: `${project.title} is ${outcome === "renewed" ? "renewed" : outcome === "renewed_short" ? "renewed, shorter" : outcome === "finale" ? "ending" : "cancelled"}`,
      body: `Season ${season.number} averaged ${Math.round(avg / 1000) / 10}M viewers. Critics ${season.criticScore ?? "—"}.`,
    });
    state.lastTurn.push(`${project.title}: ${outcome.replace("_", " ")}.`);
    if (outcome === "renewed" || outcome === "renewed_short") {
      for (const member of project.cast) {
        if (!member.active || member.writtenOut) continue;
        // A guaranteed deal cannot be written away. The dice are still rolled so careers stay in step.
        if (shouldWriteOut(state.rng, member, project.format, outcome) && !underContract(member)) {
          member.exit = "The show wrote the character out";
          member.writtenOut = true;
          member.active = false;
          const client = state.clients.find((c) => c.personId === member.personId && c.agency === "player");
          if (client) {
            client.loyalty = clamp(client.loyalty - 5, 1, 99);
            client.mood = "Uneasy";
            inbox(state, "system", `${client.name} is written out of ${project.title}`, "The show is coming back. Their character is not. Loyalty took a hit.");
          }
        }
      }
      const players = project.cast.filter((c) => c.isPlayerClient && c.active && !c.writtenOut);
      if (players.length === 0) project.playerInvolved = false;
      const nextSeason = startNextSeason(state, project, outcome === "renewed_short");
      for (const member of project.cast) if (member.active && !member.writtenOut) moveFranchiseHolds(state, member.personId, nextSeason);
      fitAroundContracts(state, project, nextSeason);
      for (const member of project.cast) {
        if (!member.active || member.writtenOut) continue;
        const clash = scheduleConflict(
          state,
          member.personId,
          nextSeason.prepStart,
          addWeeks(nextSeason.shootStart, Math.max(1, nextSeason.shootWeeks) - 1),
          project.id,
        );
        if (!clash) continue;
        member.exit = "Could not return: other work clashed with the shoot";
        member.writtenOut = true;
        member.active = false;
        const client = state.clients.find((c) => c.personId === member.personId && c.agency === "player");
        if (client) {
          client.mood = "Uneasy";
          inbox(state, "system", `${client.name} can't return for ${project.title}`, clash.message);
        }
      }
      for (const member of project.cast) {
        if (!member.active || member.writtenOut) continue;
        const move = renewalMove(state, member, nextSeason.number);
        if (move === "drop") {
          member.exit = "The studio did not bring the role back";
          member.writtenOut = true;
          member.active = false;
          const client = state.clients.find((c) => c.personId === member.personId && c.agency === "player");
          if (client) inbox(state, "offer", `${client.name} is off ${project.title}`, "The studio dropped the option, or the role was not brought back.", `/projects/${project.id}`);
          continue;
        }
        if (move === "negotiate") {
          member.active = false;
          const client = state.clients.find((c) => c.personId === member.personId && c.agency === "player");
          if (client) pushRenewal(state, project, client, member, nextSeason);
          continue;
        }
        applyStay(state, project, member, nextSeason);
      }
      for (const member of project.cast) if (member.writtenOut) member.lastSeason ??= season.number;
    } else {
      project.ended = true;
      for (const member of project.cast) {
        payCancellation(state, project, member, season.episodes);
        member.active = false;
      }
      state.holds = state.holds.filter((hold) => hold.projectId !== project.id);
    }
  }
}

function expirePaperwork(state: GameState): void {
  // A talk show waits two weeks and a brand four, then moves on.
  for (const invite of state.talkInvites ?? []) {
    if (invite.status !== "pending" || absWeek(state.date) - absWeek(invite.date) < 2) continue;
    invite.status = "declined";
    closeInbox(state, invite.id);
  }
  for (const deal of state.brandDeals) {
    if (deal.status !== "offered" || absWeek(state.date) - absWeek(deal.start) < 4) continue;
    deal.status = "declined";
    closeInbox(state, deal.id);
  }
  for (const offer of state.offers) {
    if (offer.status !== "pending") continue;
    if (cmpDate(offer.expires, state.date) > 0) continue;
    offer.status = "expired";
    closeInbox(state, offer.id);
    const project = state.projects.find((p) => p.id === offer.projectId);
    if (project?.openRole?.forPersonId === offer.personId) project.openRole = null;
    const client = state.clients.find((c) => c.personId === offer.personId);
    logDecision(state, "expired", `${client?.name ?? "Client"}: ${project?.title ?? "an offer"}`, "Left unanswered", ["Not answered before the deadline"], []);
    inbox(state, "offer", `Offer expired: ${project?.title ?? "a project"}`, `${client?.name ?? "Your client"} did not answer ${offer.studio} in time.`, `/offers?offer=${offer.id}&status=expired`);
  }
  for (const approach of state.approaches) {
    if (approach.status !== "pending") continue;
    if (cmpDate(approach.expires, state.date) >= 0) continue;
    approach.status = "expired";
    closeApproachInbox(state, approach);
    inbox(state, "approach", `${approach.name} let the meeting lapse`, `They stopped waiting on ${formatDate(approach.expires)}.`, `/meetings/${approach.id}`);
  }
  for (const client of [...state.clients]) {
    if (client.agency !== "player" || !client.contract) continue;
    const end = addWeeks(client.contract.start, client.contract.termYears * 52);
    const weeks = end.year * 52 + (end.week - 1) - (state.date.year * 52 + (state.date.week - 1));
    const warn: Record<number, string> = { 26: "Six months left", 13: "Three months left", 8: "Eight weeks left", 4: "Four weeks left", 1: "One week left" };
    if (warn[weeks]) {
      inbox(state, "system", `${client.name}'s contract ends ${formatDate(end)}`, `${warn[weeks]}. Open their contract to extend it before they walk.`, `/actors/${client.personId}?tab=contract`);
      state.lastTurn.push(`${client.name}'s contract ends ${formatDate(end)}. Extend it from their contract tab.`);
    }
    if (weeks <= 0) {
      client.agency = "unsigned";
      client.rivalId = null;
      client.contract = null;
      bumpRep(state, -1);
      inbox(state, "system", `${client.name}'s contract ended`, "They are unsigned again. Their file, including verdicts, stays in the office.", `/actors/${client.personId}`);
    }
  }
  for (const project of state.projects) {
    if (!project.openRole) continue;
    const still = state.offers.some((o) => o.projectId === project.id && o.status === "pending");
    if (still) continue;
    if (cmpDate(project.prepStart, state.date) <= 0) {
      project.openRole = null;
      if (project.cast.length === 0) project.cancelled = true;
    }
  }
}

function resolveFestivals(state: GameState, catalog: Catalog): void {
  for (const fest of state.festivals) {
    if (fest.status !== "submitted") continue;
    const ceremony = CEREMONIES.find((c) => c.id === fest.festivalId);
    if (!ceremony || ceremony.week !== state.date.week) continue;
    const project = state.projects.find((p) => p.id === fest.projectId);
    if (!project) {
      fest.status = "declined";
      continue;
    }
    const score = festivalScore(project, fest.festivalId, float(state.rng, -8, 8));
    if (score >= 62) {
      fest.status = "premiered";
      const acting = festivalPrize(state, catalog, fest.festivalId, fest.festival, project);
      const top = score >= 86 && chance(state.rng, 0.45);
      if (top) {
        fest.prize = `${fest.festival}: Best Film`;
        state.awards.unshift({ id: `aw_${++state.seq}`, ceremonyId: fest.festivalId, ceremony: fest.festival, year: state.date.year, category: "Best Film", nominees: [{ projectId: project.id, name: project.title, title: project.title }], winnerIndex: 0, level: "small", medium: "film" });
        if (project.clientDirector) {
          const director = state.clients.find((c) => c.personId === project.clientDirector!.personId);
          if (director) director.directorAcclaim = clamp((director.directorAcclaim ?? 40) + 6, 1, 99);
        }
      } else if (acting) fest.prize = `${fest.festival}: ${acting}`;
      else if (score >= 82) fest.prize = `${fest.festival} jury mention`;
      const reception = premiereEffects(project, score, top);
      for (const member of project.cast) {
        if (!member.isPlayerClient) continue;
        const client = state.clients.find((c) => c.personId === member.personId);
        if (!client) continue;
        client.stats.buzz = clamp(client.stats.buzz + 12, 1, 99);
        if (fest.prize) client.stats.talent = clamp(client.stats.talent + 1, 1, 99);
      }
      inbox(state, "award", `${project.title} plays ${fest.festival}`, `${fest.prize ? `${fest.prize}. ` : ""}${reception}`, "/awards");
    } else {
      fest.status = "declined";
      inbox(state, "news", `${fest.festival} passed on ${project.title}`, "The programmers went another way.", "/news");
    }
  }
}

function generateWorld(state: GameState, catalog: Catalog): void {
  const exclude = new Set(playerIds(state));
  if (chance(state.rng, 0.84)) spawnFilm(state, catalog, { excludePeople: exclude });
  if (chance(state.rng, 0.2)) {
    const before = state.projects.length;
    spawnSeries(state, catalog, { excludePeople: exclude });
    const created = state.projects.length > before ? state.projects[state.projects.length - 1] : undefined;
    if (created) stampWorldSeries(state, created);
  }
}

function generateOffers(state: GameState, catalog: Catalog): void {
  // Sequels were promised first, so they get the dates before any new work does.
  materializeFranchises(state, catalog);
  const agent = state.agency.staff.find((s) => s.role === "junior_agent")?.level ?? 0;
  for (const client of state.clients) {
    if (client.agency !== "player" || !client.contract || onBreak(state, client.personId)) continue;
    const pending = state.offers.filter((o) => o.personId === client.personId && o.status === "pending").length;
    if (pending >= 2) continue;
    // A pure director is not sent acting parts. Their work comes as directing offers.
    if (client.primaryFocus === "Director" && !catalog.actors.some((actor) => actor.id === client.personId)) continue;
    const share = directingShare(client);
    if (share > 0) {
      // The more of their career goes to directing, the fewer acting parts come in.
      const side = sideRng(state, 990 + client.personId + state.date.week);
      if (!chance(side, 1 - 0.9 * (share / 100))) continue;
    }
    const fameP = { Unknown: 0.12, Working: 0.18, Known: 0.28, "A-list": 0.4, Icon: 0.48 }[client.fame];
    const p = Math.min(0.8, fameP + client.stats.buzz / 350 + state.agency.reputation / 450 + agent * 0.06 + tierBias(client.fame === "Icon" ? "tentpole" : "mid") * 0);
    if (!chance(state.rng, p)) continue;
    createPlayerOffer(state, catalog, client);
    maybeSideOffer(state, catalog, client);
  }
  if (hasUpgrade(state, "casting")) {
    for (const client of state.clients) {
      if (client.agency !== "player" || !client.contract || onBreak(state, client.personId)) continue;
      if (state.offers.filter((offer) => offer.personId === client.personId && offer.status === "pending").length >= 2) continue;
      withSide(state, 8800 + client.personId + state.date.week, () => {
        if (!chance(state.rng, 0.04)) return;
        const before = state.offers.length;
        createPlayerOffer(state, catalog, client);
        logRoom(state, "casting", state.offers.length - before);
      });
    }
  }
  answerFranchiseMeetings(state, catalog);
}

function withSide<T>(state: GameState, salt: number, fn: () => T): T {
  const saved = state.rng;
  state.rng = sideRng(state, salt);
  try {
    return fn();
  } finally {
    state.rng = saved;
  }
}

function maybeSideOffer(state: GameState, catalog: Catalog, client: Client): void {
  const pending = state.offers.filter((offer) => offer.personId === client.personId && offer.status === "pending").length;
  if (pending >= 2) return;
  const volume = client.medium === "Both" ? 0.38 : client.medium === "TV" ? 0.16 : 0.05;
  withSide(state, 300 + client.personId + state.date.week, () => {
    if (!chance(state.rng, volume)) return;
    const kind = chance(state.rng, offerKindBias(client)) ? "film" : "series";
    createPlayerOffer(state, catalog, client, kind);
  });
}

function createPlayerOffer(state: GameState, catalog: Catalog, client: Client, forcedKind?: "film" | "series", regional = false): void {
  if (onBreak(state, client.personId)) return;
  const rng = state.rng;
  const kind = forcedKind ?? (client.fame === "Icon" ? "film" : chance(rng, 0.24) ? "series" : "film");
  const slot = roleForClient(rng, client, kind, ageOn(client.birthday, state.date));
  // Stars still get asked to do small films: about one film offer in four.
  const side = sideRng(state, 4400 + client.personId + state.date.year * 60 + state.date.week);
  const arthouse = kind === "film" && !regional && (client.fame === "A-list" || client.fame === "Icon") && chance(side, 0.25);
  for (let attempt = 0; attempt < 4; attempt++) {
    const total = genreTotal(state);
    let genre = preferredGenreOrBalance(state, client);
    if ((state.genreTallies[genre] ?? 0) / Math.max(1, total) > 0.14) {
      genre = GENRES.find((g) => (state.genreTallies[g] ?? 0) / Math.max(1, total) < 0.1) ?? genre;
    }
    if (arthouse) genre = pick(side, ARTHOUSE_GENRES);
    const project =
      kind === "series"
        ? spawnSeries(state, catalog, { genre, openFor: { client, role: slot.role, billing: slot.billing }, excludePeople: new Set(playerIds(state)) })
        : spawnFilm(state, catalog, {
            genre,
            openFor: { client, role: slot.role, billing: slot.billing },
            excludePeople: new Set(playerIds(state)),
            forceTier: regional || arthouse ? "indie" : tierForClient(client, genre),
          });
    if (!project) continue;
    if (regional) {
      const city = cityOf(state);
      project.logline = `${city.city} production. ${project.logline}`;
      project.studio = city.studio;
    } else if (blocksStudioOffer(state, project.budgetTier, client.filmStar)) {
      dropProject(state, project);
      continue;
    }
    const conflict = scheduleConflict(state, client.personId, project.prepStart, shootEnd(project), project.id);
    if (conflict) {
      dropProject(state, project);
      continue;
    }
    // The reason a star takes one of these: a better script and more respect, for far less money.
    if (arthouse) {
      project.scriptQuality = Math.max(project.scriptQuality, int(side, 66, 90));
      project.scriptNote = scriptNote(project.scriptQuality);
      project.prestige = Math.max(project.prestige, int(side, 70, 92));
    }
    pushOffer(state, project, client, slot.role, slot.billing);
    const offer = arthouse ? state.offers.find((row) => row.projectId === project.id) : undefined;
    if (offer) {
      offer.feeWhy = `An arthouse film. It pays a fraction of ${client.name}'s usual rate, for a strong script and awards potential.`;
      const letter = state.inbox.find((item) => item.refId === offer.id);
      if (letter) letter.title = `Arthouse offer: ${client.name} in ${project.title}`;
    }
    return;
  }
}

const ARTHOUSE_GENRES = ["Drama", "Drama", "Drama", "Romance", "Comedy", "Thriller", "Crime"];

function preferredGenreOrBalance(state: GameState, client: Client): string {
  const total = Math.max(1, genreTotal(state));
  const preferred = client.preferredGenres.find((g) => (state.genreTallies[g] ?? 0) / total < 0.12);
  if (preferred && chance(state.rng, 0.5)) return preferred;
  const missing = GENRES.find((g) => !(state.genreTallies[g] ?? 0));
  if (missing && genreTotal(state) > 10 && chance(state.rng, 0.35)) return missing;
  const weights = GENRES.map((g) => 1 / (1 + (state.genreTallies[g] ?? 0)));
  let roll = float(state.rng, 0, weights.reduce((s, n) => s + n, 0));
  for (let i = 0; i < GENRES.length; i++) {
    roll -= weights[i] ?? 0;
    if (roll <= 0) return GENRES[i]!;
  }
  return "Drama";
}

export function pushOffer(state: GameState, project: Project, client: Client, role: RoleType, billing: number): void {
  const agent = state.agency.staff.find((s) => s.role === "junior_agent")?.level ?? 0;
  const base = expectedFee(client.fame, role, project.budgetTier);
  const fee = Math.max(5_000, Math.round((base * (0.92 + agent * 0.05) * (0.9 + client.stats.reputation / 700)) / 1000) * 1000);
  const lawyer = state.agency.staff.find((s) => s.role === "lawyer")?.level ?? 0;
  const heat = client.studioHeat[project.studio] ?? 0;
  const generosity = 1.18 + float(state.rng, 0, 0.28) + lawyer * 0.06 + client.stats.reputation / 500 - heat * 0.05;
  const expiresCandidate = addWeeks(state.date, int(state.rng, 2, 5));
  const latest = addWeeks(project.prepStart, -1);
  const expires = cmpDate(expiresCandidate, latest) > 0 ? latest : expiresCandidate;
  if (cmpDate(expires, state.date) <= 0) {
    dropProject(state, project);
    return;
  }
  const offer: Offer = {
    id: nextId(state, "off"),
    projectId: project.id,
    personId: client.personId,
    role,
    character: project.openRole?.character ?? "TBD",
    fee,
    billing,
    backend: role === "Lead" || role === "Series Regular" ? int(state.rng, 0, 3) : 0,
    prestige: project.prestige,
    risk: project.risk,
    feeWhy: `Quote starts from ${client.fame} ${role} rates on a ${project.budgetTier} package, then nudges for reputation ${client.stats.reputation}${agent ? ` and your junior agents` : ""}.`,
    prestigeWhy: `Prestige leans on ${project.genres[0]} and ${project.directorName}'s acclaim (${project.directorAcclaim}).`,
    riskWhy: `Risk is the chance this dents buzz: script note "${project.scriptNote}" and a ${project.budgetTier} budget.`,
    scriptNote: project.scriptNote,
    expires,
    status: "pending",
    walkAwayFee: Math.round(fee * Math.max(1.08, generosity)),
    walkAwayBackend: Math.min(8, 2 + (lawyer > 0 ? 2 : 1)),
    minBilling: client.stats.starPower >= 76 ? 1 : Math.max(1, billing - 1),
    dateFlexible: chance(state.rng, 0.28),
    perkAvailable: chance(state.rng, lawyer > 0 ? 0.45 : 0.22),
    perk: null,
    dateShiftWeeks: 0,
    studio: project.studio,
    created: { ...state.date },
  };
  dressOffer(state, offer, project, client, role);
  state.offers.unshift(offer);
  const money = offer.pay === "episode" && offer.episodeFee
    ? `$${offer.episodeFee.toLocaleString("en-US")}/ep × ${offer.episodes} · $${offer.fee.toLocaleString("en-US")}`
    : `$${offer.fee.toLocaleString("en-US")}`;
  inbox(state, "offer", `Offer: ${client.name} in ${project.title}`, `${role}, ${money}, ${project.genres[0]}. Expires ${formatDate(expires)}.`, `/offers?offer=${offer.id}`, offer.id);
}

function dressOffer(state: GameState, offer: Offer, project: Project, client: Client, role: RoleType): void {
  const quoted = offer.fee;
  if (project.kind === "film") {
    const priced = quotePackage({
      fame: client.fame,
      role,
      tier: project.budgetTier,
      filmStar: client.filmStar,
      genre: project.genres[0] ?? "Drama",
    });
    offer.fee = priced.fee;
    offer.backend = priced.points;
    offer.backendStyle = priced.style;
    offer.bonuses = priced.bonuses;
    offer.earningsLow = priced.low;
    offer.earningsHigh = priced.high;
    offer.pay = "flat";
    offer.feeWhy = priced.why;
    const lawyer = state.agency.staff.find((row) => row.role === "lawyer")?.level ?? 0;
    offer.walkAwayBackend = canNegotiatePoints("film", role) ? priced.points + (lawyer > 0 ? 2 : 1) : 0;
  } else {
    offer.backend = 0;
    offer.walkAwayBackend = 0;
    const season = project.seasons[project.seasons.length - 1];
    if (!season) return;
    const rng = sideRng(state, offerSalt(project.id, client.personId));
    const pilotish = season.number === 1
      && !offer.renewal
      && inPilotSeason(state.date)
      && (project.format === "ongoing_drama" || project.format === "sitcom")
      && chance(rng, client.medium === "Film" ? 0.35 : 0.62);
    const quote = episodeQuote({
      fame: client.fame,
      role,
      medium: client.medium,
      filmStar: client.filmStar,
      tvStar: client.tvStar,
      season: season.number,
      episodes: season.episodes,
      format: project.format,
    });
    if (pilotish) {
      const pilotFee = Math.max(25_000, Math.round((quote.episodeFee * 1.35) / 1000) * 1000);
      const deal = pickDeal(rng, role, project.format);
      offer.pay = "pilot";
      offer.fee = pilotFee;
      offer.episodeFee = quote.episodeFee;
      offer.episodes = 1;
      offer.seasonNumber = 1;
      offer.blocks = [{ start: { ...season.shootStart }, weeks: 2, episodes: 1 }];
      offer.deal = deal;
      offer.willingness = `Pilot fee, then a series option: ${dealBlurb(deal)} Option episode fee $${quote.episodeFee.toLocaleString("en-US")}.`;
      project.origin = "pilot";
      project.pilot = {
        status: "awaiting",
        decision: addWeeks(season.shootStart, 6),
        optionSeasons: deal.seasons,
        optionRole: role,
        optionFee: quote.episodeFee,
        optionEpisodes: season.episodes,
      };
      offer.feeWhy = `Pilot money, separate from the series option. Film-star premium on the option is ${seriesPremium(client).toFixed(2)}× a TV base.`;
    } else {
      const deal = pickDeal(rng, role, project.format);
      const blocks = buildBlocks(role, season, sideRng(state, offerSalt(project.id, client.personId) + 3));
      offer.pay = "episode";
      offer.episodeFee = quote.episodeFee;
      offer.episodes = quote.episodes;
      offer.seasonNumber = season.number;
      offer.fee = quote.total;
      offer.deal = deal;
      offer.blocks = blocks;
      offer.willingness = `${quote.willingness} ${dealBlurb(deal)}`;
      offer.feeWhy = `$${quote.episodeFee.toLocaleString("en-US")} × ${quote.episodes} episodes, season ${season.number}. ${client.medium} star power TV ${client.tvStar} / film ${client.filmStar}.`;
      if (!project.origin) project.origin = project.format === "limited" || project.format === "miniseries" ? "limited" : "straight";
    }
  }
  if (quoted > 0) offer.walkAwayFee = Math.max(offer.fee, Math.round(offer.walkAwayFee * (offer.fee / quoted)));
}

function pushRenewal(state: GameState, project: Project, client: Client, member: CastMember, season: Season): void {
  const quote = renewalQuote(state, client, project, member, season);
  const expires = addWeeks(state.date, 3);
  const offer: Offer = {
    id: nextId(state, "off"),
    projectId: project.id,
    personId: client.personId,
    role: member.role,
    character: member.character,
    fee: quote.total,
    billing: member.billing,
    backend: 0,
    prestige: project.prestige,
    risk: project.risk,
    feeWhy: `Renewal for season ${season.number}. $${quote.episodeFee.toLocaleString("en-US")} an episode.`,
    prestigeWhy: project.genres[0] ?? "Series",
    riskWhy: "Walking away ends the run. A long guarantee commits them to every season.",
    scriptNote: project.scriptNote,
    expires,
    status: "pending",
    walkAwayFee: Math.round(quote.total * 1.35),
    walkAwayBackend: 0,
    minBilling: member.billing,
    dateFlexible: false,
    perkAvailable: false,
    perk: null,
    dateShiftWeeks: 0,
    studio: project.studio,
    created: { ...state.date },
    pay: "episode",
    episodeFee: quote.episodeFee,
    episodes: quote.episodes,
    seasonNumber: season.number,
    deal: quote.deal,
    blocks: quote.blocks,
    willingness: quote.willingness,
    renewal: true,
  };
  state.offers.unshift(offer);
  inbox(
    state,
    "offer",
    `Renewal: ${client.name} on ${project.title}`,
    `Season ${season.number}. $${quote.episodeFee.toLocaleString("en-US")} per episode × ${quote.episodes}. ${dealBlurb(quote.deal)} Re-sign, counter, or let them walk.`,
    `/offers?offer=${offer.id}`,
    offer.id,
  );
}

function stampWorldSeries(state: GameState, project: Project): void {
  const season = project.seasons[0];
  if (season) {
    season.producedYear ??= season.shootStart.year;
    season.releasedYear ??= season.premiere.year;
  }
  if (project.format === "limited" || project.format === "miniseries" || project.format === "anthology") {
    project.origin = "limited";
    return;
  }
  project.origin ??= "straight";
  if (project.openRole || !inPilotSeason(state.date)) return;
  if (project.format !== "ongoing_drama" && project.format !== "sitcom") return;
  const rng = sideRng(state, 17 + offerSalt(project.id, season?.episodes ?? 1));
  if (!chance(rng, 0.5)) return;
  project.origin = "pilot";
  project.pilot = {
    status: "awaiting",
    decision: addWeeks(project.shootStart, 3),
    optionSeasons: 3,
    optionRole: "Series Regular",
    optionFee: 40_000,
    optionEpisodes: season?.episodes ?? 10,
  };
}

/** Every franchise meeting ends in an answer: an offer for film one, or the reason there is none. */
function answerFranchiseMeetings(state: GameState, catalog: Catalog): void {
  const due = (state.franchiseMeetings ?? []).filter((meeting) => cmpDate(meeting.due, state.date) <= 0);
  if (!due.length) return;
  state.franchiseMeetings = state.franchiseMeetings!.filter((meeting) => !due.includes(meeting));
  for (const meeting of due) {
    const client = state.clients.find((row) => row.personId === meeting.personId && row.agency === "player" && row.contract);
    if (!client) continue;
    const read = franchiseRead(client);
    const page = `/actors/${client.personId}`;
    const tied = tiedToFranchise(client);
    if (tied) {
      inbox(state, "system", `No franchise for ${client.name}`, `They are already signed up for more ${tied} films, and the studio will not share them.`, page);
      continue;
    }
    withSide(state, 4100 + client.personId + state.date.week, () => {
      if (!chance(state.rng, read.odds)) {
        inbox(state, "system", `The studio passed on ${client.name}`, passReason(read), page);
        return;
      }
      const role: RoleType = read.draw >= 62 ? "Lead" : read.draw >= 48 ? "Co-lead" : "Supporting";
      const billing = role === "Lead" ? 1 : role === "Co-lead" ? 2 : 3;
      for (let attempt = 0; attempt < 6; attempt++) {
        const film = spawnFilm(state, catalog, {
          forceTier: read.draw >= 62 ? "tentpole" : "studio",
          openFor: { client, role, billing },
          windowFrom: addWeeks(state.date, attempt * 10),
          excludePeople: new Set(playerIds(state)),
        });
        if (!film) continue;
        if (scheduleConflict(state, client.personId, film.prepStart, shootEnd(film), film.id)) {
          dropProject(state, film);
          continue;
        }
        film.franchiseId = film.id;
        film.franchiseStarter = true;
        pushOffer(state, film, client, role, billing);
        const offer = state.offers.find((row) => row.projectId === film.id);
        if (!offer) continue;
        offer.feeWhy = `Film one of a new franchise. If it is a hit, the studio locks ${client.name} in for the sequels at higher fees.`;
        inbox(state, "offer", `They want ${client.name}: ${film.title}`, `The meeting worked. It is ${role.toLowerCase()} in film one of a franchise. A hit brings the sequels. The offer is waiting for your answer.`, `/offers?offer=${offer.id}`);
        state.lastTurn.push(`Franchise offer for ${client.name}: ${film.title}.`);
        return;
      }
      inbox(state, "system", `${client.name}'s franchise fell through on dates`, "The studio wanted them, but their diary has no room for the shoot. Keep a gap free and put them up again.", `${page}?tab=calendar`);
    });
  }
}

/**
 * Turns a franchise hold into the sequel offer, on the dates that were held. A hold that has
 * already gone by is re-dated to the next gap, so nobody is left blocked with nothing to shoot.
 */
function materializeFranchises(state: GameState, catalog: Catalog): void {
  // Holds for people who have left the agency block nothing of yours.
  state.holds = state.holds.filter((hold) => hold.kind !== "franchise" || state.clients.some((row) => row.personId === hold.personId && row.agency === "player"));
  for (const client of state.clients) {
    if (client.agency !== "player" || !client.contract) continue;
    for (const lock of client.franchises) {
      // One sequel at a time, in order.
      const film = lock.films.find((row) => row.status === "held");
      if (!film || absWeek(film.prep) - absWeek(state.date) > 16) continue;
      const waiting = state.offers.some((offer) => offer.personId === client.personId && offer.status === "pending" && state.projects.find((row) => row.id === offer.projectId)?.franchiseId === lock.id);
      if (waiting) continue;
      withSide(state, 900 + client.personId + film.number, () => offerSequel(state, catalog, client, lock, film));
    }
  }
}

function offerSequel(state: GameState, catalog: Catalog, client: Client, lock: FranchiseLock, film: FranchiseFilm): void {
  const holdId = `fr_${lock.id}_${film.number}`;
  const own = (hold: GameState["holds"][number]) => hold.kind === "franchise" && hold.personId === client.personId && hold.projectId === holdId;
  const held = state.holds.filter(own);
  state.holds = state.holds.filter((hold) => !own(hold));
  const first = firstOutingFor(state, lock.id, client.personId);
  const role: RoleType = first?.member.role ?? "Lead";
  const billing = first?.member.billing ?? 1;
  const project = spawnFilm(state, catalog, {
    genre: first?.project.genres[0],
    sequelTitle: franchiseTitle(state, lock.title, first?.project.genres[0] ?? "Drama", 500 + client.personId + film.number),
    franchiseId: lock.id,
    sequelNumber: film.number,
    forceTier: first?.project.budgetTier ?? "tentpole",
    openFor: { client, role, billing },
    excludePeople: new Set(playerIds(state)),
  });
  if (!project) {
    state.holds.push(...held);
    return;
  }
  // The sequel shoots when it was pencilled in, or the first gap after that.
  const earliest = absWeek(film.prep) >= absWeek(state.date) + 3 ? film.prep : addWeeks(state.date, 3);
  const prepWeeks = Math.max(1, absWeek(project.shootStart) - absWeek(project.prepStart));
  // The sequel itself already reserves a window for them, so it is left out of the search.
  let prep = earliest;
  for (let tries = 0; tries < 1040 && scheduleConflict(state, client.personId, prep, addWeeks(prep, prepWeeks + project.shootWeeks - 1), project.id); tries++) prep = addWeeks(prep, 1);
  const moved = absWeek(prep) !== absWeek(film.prep);
  project.prepStart = prep;
  project.shootStart = addWeeks(prep, prepWeeks);
  project.release = addWeeks(project.shootStart, project.shootWeeks + project.postWeeks);
  if (first) carryOver(state, project, first.project, client.personId, new Set(livingActors(catalog, project.shootStart).map((actor) => actor.id)));
  pushOffer(state, project, client, role, billing);
  const offer = state.offers.find((row) => row.projectId === project.id && row.status === "pending");
  if (!offer) {
    state.holds.push(...held);
    return;
  }
  film.status = "offered";
  film.prep = prep;
  offer.fee = film.fee;
  offer.walkAwayFee = Math.round(film.fee * 1.2);
  offer.pay = "flat";
  offer.feeWhy = `Franchise film ${film.number}. The fee was agreed when ${lock.title} hit.`;
  inbox(
    state,
    "offer",
    `Sequel ready for ${client.name}: ${project.title}`,
    `The offer is waiting for your answer. Prep starts ${formatDate(prep)}${moved ? ", moved from the held dates to fit the diary" : ""}. Accept it and it appears on their career.`,
    `/offers?offer=${offer.id}`,
  );
}

function generateInbound(state: GameState, catalog: Catalog): void {
  const scout = state.agency.staff.find((s) => s.role === "scout")?.level ?? 0;
  const p = 0.08 + state.agency.reputation / 280 + scout * 0.06;
  if (!chance(state.rng, Math.min(0.55, p))) return;
  const taken = new Set(state.clients.map((c) => c.personId));
  for (const approach of state.approaches) if (approach.status === "pending") taken.add(approach.personId);
  let pool = livingActors(catalog, state.date).filter((a) => !taken.has(a.id) && isEligible(a, state.era, state.date.year));
  const home = cityOf(state);
  if (home.hub !== "major") {
    const local = pool.filter((actor) => sameCountry(actor.nationality, home.country) || sameCountry(actor.placeOfBirth, home.country));
    if (local.length > 6) pool = [...local, ...pool.filter((actor) => !local.includes(actor))];
  }
  if (pool.length === 0) return;
  const person = pick(state.rng, pool.slice(0, 80).length ? pool.slice(0, Math.min(pool.length, 120)) : pool);
  pushApproach(state, catalog, person.id, { weeks: int(state.rng, 3, 6) });
}

function generateBrands(state: GameState): void {
  const candidates = state.clients.filter((c) => c.agency === "player" && c.contract && c.stats.marketability >= 60 && !onBreak(state, c.personId));
  if (candidates.length === 0 || !chance(state.rng, 0.12)) return;
  const client = pick(state.rng, candidates);
  if (state.brandDeals.some((d) => d.personId === client.personId && (d.status === "offered" || d.status === "active"))) return;
  const fee = Math.round((80_000 + client.stats.marketability * 8_000) / 1000) * 1000;
  state.brandDeals.unshift({
    id: nextId(state, "brand"),
    personId: client.personId,
    personName: client.name,
    brand: pick(state.rng, BRANDS),
    fee,
    start: { ...state.date },
    end: addWeeks(state.date, 12),
    status: "offered",
  });
  inbox(state, "money", `${client.name}: ${state.brandDeals[0]?.brand} wants a campaign`, `Fee $${fee.toLocaleString("en-US")}. Your cut is the commission. It does not block their schedule.`, `/agency#brand-${state.brandDeals[0]?.id}`, state.brandDeals[0]?.id);
}

function rivalAct(state: GameState, catalog: Catalog): void {
  if (state.date.week % 6 !== 0) return;
  const taken = new Set(state.clients.map((c) => c.personId));
  const pool = livingActors(catalog, state.date).filter((a) => !taken.has(a.id) && a.popularity > 20);
  if (pool.length) {
    const person = pick(state.rng, pool.slice(0, 40));
    const legacy = state.rivals.filter((row) => row.id === "meridian" || row.id === "northvale" || row.id === "atlas");
    const rival = pick(state.rng, legacy.length ? legacy : state.rivals);
    const client = clientFromCatalog(person, "rival", state.date, rival.id);
    client.contract = { commission: 10, start: { ...state.date }, termYears: 2, exclusive: true, exitClause: false };
    state.clients.push(client);
  }
  for (const rival of state.rivals) {
    const roster = state.clients.filter((c) => c.agency === "rival" && c.rivalId === rival.id);
    if (roster.length > 16) {
      const drop = roster[roster.length - 1];
      if (drop) state.clients = state.clients.filter((c) => c.personId !== drop.personId || c.agency === "player");
    }
  }
  const unhappy = state.clients.find((c) => c.agency === "player" && c.loyalty < 40 && (c.mood === "Unhappy" || c.mood === "Furious" || c.unhappyStreak >= 2));
  // Big names get approached even when they are only lukewarm about you.
  const prized = state.date.week % 13 === 0 ? state.clients.find((c) => c.agency === "player" && c.loyalty < 65 && (c.fame === "A-list" || c.fame === "Icon")) : undefined;
  const vulnerable = unhappy ?? prized;
  if (vulnerable && !state.events.some((e) => !e.resolved && e.type === "poach")) {
    const rival = poacherFor(state, vulnerable);
    state.events.unshift({
      id: nextId(state, "evt"),
      type: "poach",
      title: `${rival.name} is circling ${vulnerable.name}`,
      body: `${rival.name} has made ${vulnerable.name} an offer. ${poachPitch(rival.strategy, vulnerable)} Loyalty is ${vulnerable.loyalty}. This may take more than one round.`,
      personId: vulnerable.personId,
      date: { ...state.date },
      expires: addWeeks(state.date, 3),
      choices: [
        { id: "match_poach", label: "Match them and cut your commission", hint: "Drops your cut by 2 points. Loyalty recovers." },
        { id: "persuade", label: "Make the case", hint: "Works if loyalty, reputation, or your lawyer is strong. The rival may come back." },
        { id: "poach_bonus", label: "Pay a loyalty bonus", hint: "$75,000 now. Usually ends it." },
        { id: "let_go", label: "Let them walk", hint: "They leave. Reputation dips." },
      ],
    });
    inbox(state, "event", state.events[0]!.title, state.events[0]!.body, `/dashboard#event-${state.events[0]!.id}`, state.events[0]!.id);
  }
}

/** Rivals do not all hunt the same way. Poachers go after anyone shaky, prestige shops after award winners, commercial shops after box office names. */
function poacherFor(state: GameState, client: Client): Rival {
  const winner = state.awards.some((a) => a.nominees[a.winnerIndex]?.personId === client.personId);
  const weights = state.rivals.map((rival) => {
    const size = rival.size === "mega" ? 2 : rival.size === "mid" ? 1.2 : 0.6;
    const hunt = rival.strategy === "Poacher" ? 4 : rival.strategy === "Cautious" ? 0.3 : rival.strategy === "Prestige" ? (winner ? 4 : 0.7) : rival.strategy === "Commercial" ? (client.stats.starPower >= 60 ? 4 : 0.7) : 1;
    return Math.max(0.05, hunt * size);
  });
  return weightedPick(state.rng, state.rivals, weights);
}

function poachPitch(strategy: string | undefined, client: Client): string {
  switch (strategy) {
    case "Poacher": return `They are known for going after other shops' clients and have promised ${client.name} a bigger cut of everything.`;
    case "Prestige": return `They pitch themselves as the home of serious work and have promised ${client.name} the best scripts.`;
    case "Commercial": return `They run the big franchises and have promised ${client.name} the biggest paydays.`;
    case "Developer": return `They make their own films and have promised ${client.name} a first-look deal.`;
    default: return "They are slow and careful, so this offer is a serious one.";
  }
}

function maybeEvent(state: GameState, options: AdvanceOptions): boolean {
  // A directing job is an invitation: it lapses by itself and holds nothing up.
  const open = state.events.find((e) => !e.resolved && !JOB_EVENT_TYPES.includes(e.type));
  if (open) {
    if (cmpDate(open.expires, state.date) < 0) {
      const fallback = open.choices[0];
      if (fallback) {
        applyEventChoice(state, open.id, fallback.id);
        inbox(state, "event", `${open.title} settled itself`, `You waited it out. Default: ${fallback.label}.`);
      }
    } else if (!options.autoResolveEvents) return true;
  }
  const players = state.clients.filter((c) => c.agency === "player");
  if (players.length === 0) return false;
  const publicist = state.agency.staff.find((s) => s.role === "publicist")?.level ?? 0;
  if (!chance(state.rng, Math.max(0.05, 0.16 - publicist * 0.03))) return false;
  const life = lifeEventFor(state, players);
  const event = life ? buildEvent(state, life.client, life.type) : buildEvent(state, pick(state.rng, players));
  if (!event) return false;
  // The same kind of story does not hit the same person again within eight weeks.
  if (repeatsRecently(state, event)) return false;
  if (life) life.client.lifeEventAt = absWeek(state.date);
  state.events.unshift(event);
  inbox(state, "event", event.title, event.body, `/dashboard#event-${event.id}`, event.id);
  state.lastTurn.push(event.title);
  if (options.autoResolveEvents) {
    applyEventChoice(state, event.id, event.choices[0]!.id);
    return false;
  }
  return true;
}

const EVENT_COOLDOWN_WEEKS = 8;

function repeatsRecently(state: GameState, event: GameState["events"][number]): boolean {
  const now = absWeek(state.date);
  return state.events.some((other) => other.id !== event.id && other.type === event.type && other.personId === event.personId && now - absWeek(other.date) < EVENT_COOLDOWN_WEEKS);
}

type LifeType = "burnout" | "breakdown" | "comeback";

/** Stories that grow out of how a client has been treated, not out of the dice. Rare, and never twice in a year for one person. */
function lifeEventFor(state: GameState, players: Client[]): { client: Client; type: LifeType } | null {
  const now = absWeek(state.date);
  const free = players.filter((c) => c.lifeEventAt == null || now - c.lifeEventAt >= 52);
  const broken = free.find((c) => (c.strain ?? 0) >= 2);
  if (broken) return { client: broken, type: "breakdown" };
  if (!chance(state.rng, 0.35)) return null;
  const booked = (c: Client) => state.projects.filter((p) => !p.ended && !p.cancelled && p.cast.some((m) => m.personId === c.personId && m.active && !m.writtenOut) && absWeek(p.release) <= now + 52).length;
  const tired = free.find((c) => booked(c) >= 3);
  if (tired) return { client: tired, type: "burnout" };
  const faded = free.find((c) => c.fame !== "Unknown" && c.stats.buzz <= 22 && (ageOn(c.birthday, state.date) ?? 30) >= 30 && booked(c) === 0);
  if (faded) return { client: faded, type: "comeback" };
  return null;
}

function buildEvent(state: GameState, client: Client, forced?: LifeType): GameState["events"][number] | null {
  const rng = state.rng;
  const project = state.projects.find((p) => p.playerInvolved && p.cast.some((c) => c.personId === client.personId && c.active) && !p.ended && !p.cancelled);
  const types = ["scandal", "injury", "feud", "strike", "leave", "indie", "franchise", "viral", "director", "delay"];
  let type: string = forced ?? pick(rng, types);
  // Nobody gets courted twice at once, or while already signed to sequels.
  if (type === "franchise" && (awaitingFranchise(state, client.personId) || tiedToFranchise(client))) type = "viral";
  if (type === "scandal" && hasUpgrade(state, "privacy") && state.date.week % 2 === 0) {
    logRoom(state, "privacy", 1);
    type = "viral";
  }
  const expires = addWeeks(state.date, 3);
  const base = { id: nextId(state, "evt"), personId: client.personId, projectId: project?.id, date: { ...state.date }, expires, resolved: undefined };
  if (type === "burnout") {
    return { ...base, type, title: `${client.name} is running on empty`, body: "Three jobs back to back, and the calls have got short. They have not asked for time off. They are about to.", choices: [
      { id: "rest", label: "Book eight weeks off now", hint: "A hold blocks new work. Loyalty and talent recover." },
      { id: "push_on", label: "Tell them to push through", hint: "Keeps the money coming. Mood drops, and they may not hold up." },
    ] };
  }
  if (type === "breakdown") {
    return { ...base, type, title: `${client.name} has collapsed`, body: `You asked a lot and they gave it. Now they cannot work, and the town has noticed. What you do next is what they will remember.`, choices: [
      { id: "clear_calendar", label: "Clear twelve weeks and stand by them", hint: "A long hold. Loyalty and buzz hold up, and the strain is gone." },
      { id: "cover_quietly", label: "Cover it quietly, $50,000", hint: "A private recovery and a calm statement. Loyalty recovers, mood does not." },
      { id: "move_on", label: "Say they are unavailable and move on", hint: "They will not forgive it. Loyalty collapses, and so does your reputation among clients." },
    ] };
  }
  if (type === "comeback") {
    return { ...base, type, title: `${client.name} wants a second act`, body: "The phone has gone quiet and they know it. They want a plan, not a pep talk.", choices: [
      { id: "comeback_push", label: "Fund a comeback push, $40,000", hint: "Press, a profile, a festival-circuit role. Big buzz, a little star power." },
      { id: "reinvent_tv", label: "Steer them to television", hint: "Their TV standing rises and film dips. Slow and steady." },
      { id: "wait_it_out", label: "Wait for the right script", hint: "No spend. They hope you mean it." },
    ] };
  }
  if (type === "scandal") {
    return { ...base, type, title: `A messy story about ${client.name}`, body: "A fictional tabloid has a vague, unflattering story. Nothing criminal. Everyone is already texting.", choices: [
      { id: "apologize", label: "Put out a plain apology", hint: "Buzz drops, reputation steadies." },
      { id: "ignore", label: "Say nothing", hint: "It lingers, and reputation suffers." },
      { id: "spin", label: "Let the publicist reframe it", hint: "Softer hit. Works best if you employ one." },
    ] };
  }
  if (type === "injury" && project && cmpDate(project.prepStart, state.date) <= 0 && cmpDate(state.date, shootEnd(project)) <= 0) {
    return { ...base, type, title: `${client.name} got hurt on ${project.title}`, body: "A stunt rehearsal went wrong. Nothing career-ending, but the week is gone.", choices: [
      { id: "delay", label: "Push the shoot two weeks", hint: "Dates move. The insurer is happier than the studio." },
      { id: "push", label: "Ask them to work through it", hint: "Keeps the date. Mood and reputation drop." },
    ] };
  }
  if (type === "feud") {
    return { ...base, type, title: `${client.name} is in a public feud`, body: "A co-star said something dismissive in a junket. It is now a personality.", choices: [
      { id: "mediate", label: "Shut it down privately", hint: "Quiet, small loyalty gain." },
      { id: "side_client", label: "Back your client in public", hint: "They love it. The town likes it less." },
      { id: "side_other", label: "Tell your client to let it go, loudly", hint: "They will not thank you." },
    ] };
  }
  if (type === "strike") {
    return { ...base, type, title: "A union action pauses sets across town", body: "Fictional, industry-wide, and awkward for anyone mid-shoot. Your clients are asking where you stand.", projectId: project?.id, choices: [
      { id: "support_strike", label: "Support the stoppage", hint: "Reputation up. A shoot may slip two weeks." },
      { id: "cross_line", label: "Tell them to keep working", hint: "You look cheap. Reputation takes a real hit." },
    ] };
  }
  if (type === "leave") {
    return { ...base, type, title: `${client.name} needs personal leave`, body: "They are asking for six weeks away from the calendar. They will not explain it in an email.", choices: [
      { id: "grant_leave", label: "Clear the six weeks", hint: "A hold blocks new work. Loyalty rises." },
      { id: "insist", label: "Tell them the timing is impossible", hint: "You keep the dates and lose the relationship." },
    ] };
  }
  if (type === "indie") {
    return { ...base, type, title: `${client.name} wants to make a tiny movie`, body: "A friend has a script and no money. Fifty thousand from the agency would get a tiny film or a short TV series made, with them in the lead.", choices: [
      { id: "back_indie", label: "Fund a tiny film, $50,000", hint: "A real small film with them in the lead. You get back what it earns." },
      { id: "back_series", label: "Fund a short TV series, $50,000", hint: "Six to eight episodes. Judged on its reviews. You get back what it earns." },
      { id: "pass_indie", label: "Wish them luck", hint: "No spend. They notice." },
    ] };
  }
  if (type === "franchise") {
    return { ...base, type, title: `A franchise is sniffing around ${client.name}`, body: `It would lock a character for years and pay like it. It would also define them. Take the meeting and the studio answers in about ${FRANCHISE_ANSWER_WEEKS} weeks. ${franchiseRead(client).outlook}`, choices: [
      { id: "encourage_franchise", label: "Tell them to take the meeting", hint: "An offer or a clear no follows. They lean commercial next." },
      { id: "caution_franchise", label: "Walk them through the trap", hint: "No meeting. A little loyalty." },
    ] };
  }
  if (type === "viral") {
    return { ...base, type, title: `${client.name} is suddenly everywhere`, body: "A clip escaped. It is flattering, mostly, and very loud.", choices: [
      { id: "lean_in", label: "Feed it", hint: "Big buzz, a nick to reputation." },
      { id: "stay_quiet", label: "Let it pass", hint: "A smaller, cleaner bump." },
    ] };
  }
  if (type === "director" && project) {
    return { ...base, type, title: `${client.name} and the director of ${project.title} are not speaking`, body: "Notes have turned into a standoff. Someone has to blink.", choices: [
      { id: "back_actor", label: "Back your client", hint: "Loyalty up. The set stays tense." },
      { id: "back_director", label: "Ask your client to take the note", hint: "The movie may be better. They may not forgive you." },
    ] };
  }
  if (type === "delay" && project && cmpDate(project.prepStart, state.date) <= 0 && cmpDate(state.date, shootEnd(project)) <= 0) {
    return { ...base, type, title: `${project.title} is running over`, body: "Weather, or a rewrite, or both. The studio wants the cast to absorb it.", choices: [
      { id: "accept_delay", label: "Accept a two-week slip", hint: "Dates move. Nobody is the villain." },
      { id: "pay_overtime", label: "Cover $20,000 so the date holds", hint: "Cash out. Mood holds." },
    ] };
  }
  return { ...base, type: "viral", title: `${client.name} had a strange week`, body: "Nothing fatal. They want to know you noticed.", choices: [
    { id: "stay_quiet", label: "Check in and leave it", hint: "A small buzz bump." },
    { id: "lean_in", label: "Make a thing of it", hint: "Louder." },
  ] };
}

function writeNews(state: GameState): void {
  if (state.lastTurn.length === 0 && chance(state.rng, 0.4)) {
    const genre = pick(state.rng, GENRES);
    const trend = state.genreTrends[genre] ?? 1;
    state.news.unshift({
      id: `news_${++state.seq}`,
      date: { ...state.date },
      headline: trend >= 1.05 ? `${genre} is the easy yes this year` : trend <= 0.9 ? `Buyers are cooling on ${genre.toLowerCase()}` : `A quiet week on the ${genre.toLowerCase()} desks`,
      body: `The ${genre.toLowerCase()} trend is ${trend.toFixed(2)}. Studios are pricing offers accordingly.`,
    });
  }
  if (state.news.length > 80) state.news.length = 80;
}

/** A name needs feeding. With a thin roster, reputation slips a point every quarter, down to a floor of 25. */
function fadeReputation(state: GameState): void {
  if (state.date.week % 13 !== 0) return;
  const mine = state.clients.filter((c) => c.agency === "player").length;
  if (mine >= 4 || state.agency.reputation <= 25) return;
  state.agency.reputation = Math.max(25, state.agency.reputation - (mine === 0 ? 2 : 1));
  state.agency.tier = agencyTier(state.agency.reputation);
}

function trim(state: GameState): void {
  if (state.inbox.length > 100) state.inbox.length = 100;
  if (state.events.length > 40) state.events.length = 40;
  if (state.ceremoniesRun.length > 80) state.ceremoniesRun.splice(0, state.ceremoniesRun.length - 60);
}

function inbox(state: GameState, kind: GameState["inbox"][number]["kind"], title: string, body: string, href?: string, refId?: string): void {
  state.inbox.unshift({ id: `in_${++state.seq}`, date: { ...state.date }, kind, title, body, href, read: false, resolved: false, refId });
}

function playerIds(state: GameState): number[] {
  return state.clients.filter((c) => c.agency === "player").map((c) => c.personId);
}

function dropProject(state: GameState, project: Project): void {
  state.projects = state.projects.filter((p) => p.id !== project.id);
  const genre = project.genres[0];
  if (genre && state.genreTallies[genre]) state.genreTallies[genre] -= 1;
  state.usedTitles = state.usedTitles.filter((t) => t !== project.title.toLowerCase());
}
