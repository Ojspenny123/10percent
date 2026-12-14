import { book } from "./actions";
import { cancellationBuyout, episodeQuote } from "./career";
import { sideRng } from "./career";
import { STREAMERS } from "./constants";
import { characterName, loglineFor, scriptNote } from "./copy";
import { fullSeasonBlock } from "./deals";
import { applyDirector, blankProject, castFromClient, makeTitle, nextId, rememberTitle } from "./generate";
import { clamp } from "./people";
import { chance, float, int } from "./rng";
import { absWeek, addWeeks, cmpDate, formatDate, scheduleConflict } from "./schedule";
import type { ActionResult, Catalog, CastMember, Client, GameState, LibraryOffer, OwnShow, Project, RoleType, Season, SeriesFormat, ShowTier } from "./types";

const usd = (amount: number) => `$${Math.round(amount).toLocaleString("en-US")}`;

export const SHOW_FORMATS: { format: SeriesFormat; name: string; episodes: number; blurb: string }[] = [
  { format: "ongoing_drama", name: "Weekly drama", episodes: 10, blurb: "One episode a week. Can run for years." },
  { format: "sitcom", name: "Sitcom", episodes: 13, blurb: "Cheaper per episode, longer seasons, and it sells well to reruns." },
  { format: "streaming", name: "Streaming series", episodes: 8, blurb: "The whole season drops at once. Short seasons, big budgets." },
  { format: "limited", name: "Limited series", episodes: 6, blurb: "One story, one season. Prestige, but it can never come back." },
];

export const SHOW_TIERS: Record<ShowTier, { name: string; base: number; blurb: string }> = {
  low: { name: "Low budget", base: 350_000, blurb: "Cheap sets and a small crew. Networks pay less." },
  standard: { name: "Standard", base: 900_000, blurb: "What most network shows cost." },
  prestige: { name: "Prestige", base: 2_200_000, blurb: "Big sets, great crew. Critics notice." },
  event: { name: "Event", base: 5_000_000, blurb: "Film money on a screen. Only for a sure thing." },
};

export const DEVELOPMENT_FEE = 15_000;
const MAX_OPEN = 3;
const MAX_CAST = 5;

function clone(state: GameState): GameState {
  return structuredClone(state);
}
function fail(state: GameState, message: string): ActionResult {
  return { state, ok: false, message };
}
function ok(state: GameState, message: string, href?: string): ActionResult {
  return { state, ok: true, message, href };
}
function note(state: GameState, kind: "system" | "money" | "news", title: string, body: string, href?: string): void {
  state.inbox.unshift({ id: `in_${++state.seq}`, date: { ...state.date }, kind, title, body, href, read: false, resolved: false });
}
function find(state: GameState, id: string): OwnShow | undefined {
  return (state.ownShows ?? []).find((row) => row.id === id);
}
export function showTitle(show: OwnShow): string {
  return show.conceptIndex == null ? `New ${show.genre.toLowerCase()} show` : show.concepts[show.conceptIndex]!.title;
}
function shuffled<T>(rng: ReturnType<typeof sideRng>, items: readonly T[]): T[] {
  const out = [...items];
  for (let i = out.length - 1; i > 0; i--) {
    const j = int(rng, 0, i);
    [out[i], out[j]] = [out[j]!, out[i]!];
  }
  return out;
}
function spec(format: SeriesFormat) {
  return SHOW_FORMATS.find((row) => row.format === format)!;
}

/** What one episode costs: the crew and sets, plus every signed star's fee. */
export function episodeCost(show: OwnShow, season = 1): number {
  const base = SHOW_TIERS[show.tier].base * (show.format === "sitcom" ? 0.7 : 1) * Math.pow(1.04, Math.max(0, season - 1));
  return Math.round((base + show.cast.reduce((sum, slot) => sum + slot.episodeFee, 0)) / 1000) * 1000;
}

function castQuote(client: Client, role: RoleType, format: SeriesFormat, episodes: number): number {
  return episodeQuote({ fame: client.fame, role, medium: client.medium, filmStar: client.filmStar, tvStar: client.tvStar, season: 1, episodes, format }).episodeFee;
}

export function developShow(input: GameState, genre: string, format: SeriesFormat, tier: ShowTier): ActionResult {
  const state = clone(input);
  state.ownShows ??= [];
  if (state.gameOver) return fail(state, "The agency is closed.");
  if (!SHOW_FORMATS.some((row) => row.format === format)) return fail(state, "Pick a kind of show.");
  if (!SHOW_TIERS[tier]) return fail(state, "Pick a budget.");
  if (state.ownShows.filter((row) => row.stage === "development" || row.stage === "pilot" || row.stage === "pitch").length >= MAX_OPEN) return fail(state, "Three shows are already in development. Finish or drop one.");
  if (state.agency.cash < DEVELOPMENT_FEE) return fail(state, `Development costs ${usd(DEVELOPMENT_FEE)}. Cash does not cover it.`);
  book(state, -DEVELOPMENT_FEE, `TV development · ${genre}`, "production");
  const rng = sideRng(state, 910 + state.ownShows.length + state.seq);
  const used = new Set(state.usedTitles);
  const concepts = [0, 1, 2].map(() => {
    const title = makeTitle(rng, genre, used);
    rememberTitle(state, title);
    return { title, logline: loglineFor(rng, genre), hook: int(rng, 28, 96), scriptQuality: int(rng, 38, 92) };
  });
  const show: OwnShow = {
    id: nextId(state, "show"),
    stage: "development",
    genre,
    format,
    tier,
    concepts,
    conceptIndex: null,
    cast: [],
    bids: [],
    projectId: null,
    offers: [],
    totals: { spent: DEVELOPMENT_FEE, licence: 0, ads: 0, sales: 0 },
    created: { ...state.date },
  };
  state.ownShows.unshift(show);
  return ok(state, `${concepts[0]!.title} and two other pitches are on the desk.`, `/shows/${show.id}`);
}

export function chooseShowConcept(input: GameState, id: string, index: number): ActionResult {
  const state = clone(input);
  const show = find(state, id);
  if (!show || show.stage !== "development") return fail(state, "That show is past the writing stage.");
  if (!show.concepts[index]) return fail(state, "Pick one of the three pitches.");
  show.conceptIndex = index;
  return ok(state, `${show.concepts[index]!.title} is the one.`, `/shows/${id}`);
}

export function castShow(input: GameState, id: string, personId: number, role: RoleType, seasons: number): ActionResult {
  const state = clone(input);
  const show = find(state, id);
  if (!show || (show.stage !== "development" && show.stage !== "pilot")) return fail(state, "Cast is picked before the pilot shoots.");
  const client = state.clients.find((row) => row.personId === personId && row.agency === "player" && row.contract);
  if (!client) return fail(state, "Only your own signed clients can be cast.");
  if (show.cast.some((slot) => slot.personId === personId)) return fail(state, `${client.name} is already in it.`);
  if (show.cast.length >= MAX_CAST) return fail(state, `A show has room for ${MAX_CAST} leads here.`);
  const kind: RoleType = role === "Lead" ? "Lead" : "Series Regular";
  const run = clamp(Math.round(seasons), 1, 7);
  const fee = castQuote(client, kind, show.format, spec(show.format).episodes);
  show.cast.push({ personId, name: client.name, role: kind, episodeFee: fee, seasons: show.format === "limited" ? 1 : run });
  return ok(state, `${client.name} is in at ${usd(fee)} an episode${show.format === "limited" || run === 1 ? "" : `, signed for ${run} seasons`}.`, `/shows/${id}`);
}

export function uncastShow(input: GameState, id: string, personId: number): ActionResult {
  const state = clone(input);
  const show = find(state, id);
  if (!show || show.stage !== "development") return fail(state, "The cast is locked once the pilot is shot.");
  show.cast = show.cast.filter((slot) => slot.personId !== personId);
  return ok(state, "Taken out of the cast.", `/shows/${id}`);
}

export function pilotCostOf(show: OwnShow): number {
  return Math.round((episodeCost(show) * 1.4) / 1000) * 1000;
}

export function shootPilot(input: GameState, id: string, startsInWeeks: number): ActionResult {
  const state = clone(input);
  const show = find(state, id);
  if (!show || (show.stage !== "development" && !(show.stage === "passed" && !show.retooled))) return fail(state, "That show is not ready for a pilot.");
  if (show.conceptIndex == null) return fail(state, "Pick one of the three pitches first.");
  if (show.cast.length === 0) return fail(state, "Cast at least one lead before the pilot.");
  const retool = show.stage === "passed";
  const cost = Math.round(pilotCostOf(show) * (retool ? 0.45 : 1));
  if (state.agency.cash < cost) return fail(state, `The pilot costs ${usd(cost)}. Cash does not cover it.`);
  const start = addWeeks(state.date, clamp(Math.round(startsInWeeks) || 6, 3, 40));
  const end = addWeeks(start, 3);
  for (const slot of show.cast) {
    const clash = scheduleConflict(state, slot.personId, start, end, show.projectId ?? undefined);
    if (clash) return fail(state, `${slot.name} is not free then. ${clash.message}`);
  }
  book(state, -cost, `${retool ? "Pilot reshoot" : "Pilot"} · ${showTitle(show)}`, "pilot");
  show.totals.spent += cost;
  show.pilotCost = cost;
  show.pilotStart = start;
  show.pilotWeeks = 3;
  show.stage = "pilot";
  show.retooled = retool || show.retooled;
  show.bids = [];
  return ok(state, `The pilot shoots from ${formatDate(start)}. ${usd(cost)} spent.`, `/shows/${id}`);
}

export function abandonShow(input: GameState, id: string): ActionResult {
  const state = clone(input);
  const show = find(state, id);
  if (!show || show.stage === "running" || show.stage === "ended") return fail(state, "That show is already on air.");
  state.ownShows = (state.ownShows ?? []).filter((row) => row.id !== id);
  return ok(state, "Dropped. The money spent is gone.", "/shows");
}

function networkWindow(state: GameState, startsInWeeks: number, episodes: number) {
  const prepStart = addWeeks(state.date, clamp(Math.round(startsInWeeks) || 8, 6, 40));
  const shootStart = addWeeks(prepStart, 4);
  const shootWeeks = Math.max(5, Math.round(episodes * 0.7));
  const premiere = addWeeks(shootStart, shootWeeks + 6);
  return { prepStart, shootStart, shootWeeks, premiere };
}

export function acceptBid(input: GameState, catalog: Catalog, id: string, bidIndex: number, startsInWeeks: number): ActionResult {
  const state = clone(input);
  const show = find(state, id);
  if (!show || show.stage !== "pitch") return fail(state, "No network is waiting on an answer.");
  const bid = show.bids[bidIndex];
  if (!bid) return fail(state, "That offer is gone.");
  if (cmpDate(bid.expires, state.date) < 0) return fail(state, "That offer has run out.");
  const episodes = bid.episodes;
  const win = networkWindow(state, startsInWeeks, episodes);
  const finish = addWeeks(win.shootStart, win.shootWeeks - 1);
  for (const slot of show.cast) {
    const clash = scheduleConflict(state, slot.personId, win.prepStart, finish);
    if (clash) return fail(state, `${slot.name} is not free for that shoot. Start later. ${clash.message}`);
  }
  const rng = sideRng(state, 930 + state.seq);
  const concept = show.concepts[show.conceptIndex!]!;
  const director = applyDirector(rng, catalog, [show.genre], win.shootStart);
  const schedule = show.format === "streaming" ? "binge" : "weekly";
  const season: Season = {
    number: 1,
    episodes,
    episodeMinutes: show.format === "sitcom" ? 22 : 50,
    schedule,
    prepStart: win.prepStart,
    shootStart: win.shootStart,
    shootWeeks: win.shootWeeks,
    premiere: win.premiere,
    episodesAired: 0,
    viewership: [],
    renewal: "pending",
    reviews: [],
    producedYear: win.shootStart.year,
    releasedYear: win.premiere.year,
  };
  const cast: CastMember[] = [];
  show.cast.forEach((slot, index) => {
    const client = state.clients.find((row) => row.personId === slot.personId && row.agency === "player");
    if (!client) return;
    const member = castFromClient(client, slot.role, index + 1, slot.episodeFee * episodes, 0, characterName(rng));
    member.episodeFee = slot.episodeFee;
    member.episodes = episodes;
    member.blocks = [fullSeasonBlock(season)];
    member.seasonNumber = 1;
    member.commissionRate = client.contract?.commission;
    member.seriesDeal = { style: slot.seasons > 1 ? "guaranteed" : "single", seasons: slot.seasons, seasonsServed: 1, annualBump: 0.06, episodeFee: slot.episodeFee, role: slot.role };
    cast.push(member);
  });
  const cost = episodeCost(show);
  const project = blankProject(state, {
    kind: "series",
    title: concept.title,
    genres: [show.genre],
    logline: concept.logline,
    budgetTier: show.tier === "event" ? "studio" : show.tier === "low" ? "indie" : "mid",
    budget: cost * episodes,
    marketing: Math.round(cost * episodes * 0.12),
    ...director,
    prepStart: win.prepStart,
    shootStart: win.shootStart,
    shootWeeks: win.shootWeeks,
    postWeeks: 4,
    release: win.premiere,
    format: show.format,
    network: bid.network,
    episodeMinutes: season.episodeMinutes,
    seasons: [season],
    studio: bid.network,
    phase: "development",
    scriptQuality: clamp(concept.scriptQuality * 0.6 + (show.pilotQuality ?? 55) * 0.4, 25, 96),
    scriptNote: scriptNote(concept.scriptQuality),
    prestige: clamp(55 + (show.tier === "prestige" || show.tier === "event" ? 12 : 0) + (show.format === "limited" ? 10 : 0)),
    risk: 40,
    cast,
    playerInvolved: true,
    origin: show.format === "limited" ? "limited" : "straight",
  });
  project.ownShowId = show.id;
  state.projects.push(project);
  show.projectId = project.id;
  show.stage = "running";
  show.licenceRatio = bid.licenceRatio;
  show.bids = [];
  show.paidWeeks = {};
  show.adsCounted = {};
  show.settled = 0;
  note(state, "news", `${project.title} is on order`, `${bid.network} ordered ${episodes} episodes. It starts shooting ${formatDate(win.shootStart)} and premieres ${formatDate(win.premiere)}.`, `/shows/${show.id}`);
  return ok(state, `${bid.network} ordered ${episodes} episodes of ${project.title}. Premieres ${formatDate(win.premiere)}.`, `/shows/${show.id}`);
}

/** Pilot wraps, the networks look at it, and answers come back. */
function tickPilots(state: GameState): void {
  for (const show of state.ownShows ?? []) {
    if (show.stage === "pilot" && show.pilotStart) {
      const wrap = addWeeks(show.pilotStart, (show.pilotWeeks ?? 3) + 1);
      if (cmpDate(state.date, wrap) < 0) continue;
      const rng = sideRng(state, 950 + state.seq + show.cast.length);
      const concept = show.concepts[show.conceptIndex!]!;
      const clients = show.cast.map((slot) => state.clients.find((row) => row.personId === slot.personId)).filter((row): row is Client => Boolean(row));
      const talent = clients.length ? clients.reduce((sum, row) => sum + row.stats.talent, 0) / clients.length : 50;
      const star = clients.length ? clients.reduce((sum, row) => sum + row.stats.starPower, 0) / clients.length : 40;
      const bonus = show.tier === "prestige" ? 4 : show.tier === "event" ? 6 : show.tier === "low" ? -3 : 0;
      const quality = clamp(concept.scriptQuality * 0.5 + talent * 0.25 + star * 0.25 + bonus + float(rng, -8, 8), 10, 98);
      show.pilotQuality = Math.round(quality);
      show.stage = "pitch";
      show.decision = addWeeks(state.date, 3);
      note(state, "system", `Pilot for ${showTitle(show)} is cut`, `The networks are watching it. Answers in about three weeks.`, `/shows/${show.id}`);
      continue;
    }
    if (show.stage === "pitch" && show.decision && show.bids.length === 0 && cmpDate(state.date, show.decision) >= 0) {
      const rng = sideRng(state, 960 + state.seq + show.cast.length);
      const quality = show.pilotQuality ?? 50;
      const star = show.cast.length ? show.cast.reduce((sum, slot) => sum + (state.clients.find((row) => row.personId === slot.personId)?.stats.starPower ?? 40), 0) / show.cast.length : 40;
      for (const network of shuffled(rng, STREAMERS).slice(0, 6)) {
        if (show.bids.length >= 3) break;
        const appetite = clamp((quality - 35) / 40 + (star - 50) / 250 + network.strategy * 0.4, 0.04, 0.92);
        if (!chance(rng, appetite)) continue;
        const base = spec(show.format).episodes;
        show.bids.push({
          network: network.name,
          episodes: Math.max(6, Math.min(base + 2, base + int(rng, -2, 2))),
          licenceRatio: Math.round(clamp(0.68 + (quality - 50) / 220 + network.reach * 0.06 + float(rng, -0.05, 0.08), 0.62, 1.08) * 100) / 100,
          expires: addWeeks(state.date, 5),
        });
      }
      if (show.bids.length === 0) {
        show.stage = "passed";
        note(state, "system", `Every network passed on ${showTitle(show)}`, `The pilot scored ${quality}. You can reshoot it once for 45% of the cost, or drop the show.`, `/shows/${show.id}`);
      } else {
        note(state, "system", `${show.bids.length} ${show.bids.length === 1 ? "network wants" : "networks want"} ${showTitle(show)}`, `Best licence: ${Math.round(Math.max(...show.bids.map((bid) => bid.licenceRatio)) * 100)}% of cost. They stay open for five weeks.`, `/shows/${show.id}`);
      }
      continue;
    }
    if (show.stage === "pitch" && show.bids.length > 0 && show.bids.every((bid) => cmpDate(bid.expires, state.date) < 0)) {
      show.bids = [];
      show.stage = "passed";
      note(state, "system", `The offers for ${showTitle(show)} ran out`, "You can reshoot the pilot once, or drop the show.", `/shows/${show.id}`);
    }
  }
}

function seasonEpisodeCost(show: OwnShow, season: Season): number {
  return episodeCost(show, season.number);
}

function seasonLicence(show: OwnShow, season: Season): number {
  const bump = Math.pow(1.05, Math.max(0, season.number - 1));
  return Math.round(seasonEpisodeCost(show, season) * (show.licenceRatio ?? 0.8) * bump);
}

function averageViewers(project: Project, upTo: number, from = 1): number {
  const rows = project.seasons.filter((row) => row.number >= from && row.number <= upTo && row.viewership.length);
  const all = rows.flatMap((row) => row.viewership);
  return all.length ? all.reduce((sum, value) => sum + value, 0) / all.length : 0;
}

/** What streaming services will pay for the episodes made since the last sale. */
export function libraryValue(show: OwnShow, project: Project): { amount: number; episodes: number; through: number } | null {
  const done = project.seasons.filter((row) => row.renewal !== "pending" && row.number > (show.soldThrough ?? 0));
  if (!done.length) return null;
  const through = done[done.length - 1]!.number;
  const episodes = done.reduce((sum, row) => sum + row.episodes, 0);
  const cost = done.reduce((sum, row) => sum + seasonEpisodeCost(show, row) * row.episodes, 0);
  const viewers = averageViewers(project, through, done[0]!.number);
  const critic = project.criticScore ?? 55;
  const multiple = clamp(0.4 + viewers / 5_000_000 * 0.7 + critic / 220, 0.3, 2.4);
  return { amount: Math.round((cost * multiple) / 10_000) * 10_000, episodes, through };
}

function settleSeasons(state: GameState, show: OwnShow, project: Project): void {
  const settled = project.seasons.filter((row) => row.renewal !== "pending").length;
  if (settled <= (show.settled ?? 0)) return;
  show.settled = settled;
  const value = libraryValue(show, project);
  if (!value) return;
  const rng = sideRng(state, 970 + settled + state.seq);
  const buyers = shuffled(rng, STREAMERS).slice(0, 3);
  show.offers = buyers.map((buyer, index): LibraryOffer => ({
    id: `lib_${++state.seq}`,
    kind: "streaming",
    buyer: buyer.name,
    amount: Math.round((value.amount * clamp(0.88 + buyer.reach * 0.1 + float(rng, -0.06, 0.1) - index * 0.02, 0.7, 1.3)) / 10_000) * 10_000,
    throughSeason: value.through,
    expires: addWeeks(state.date, 10),
  }));
  const episodesTotal = project.seasons.reduce((sum, row) => sum + (row.renewal !== "pending" ? row.episodes : 0), 0);
  if (!show.syndicated && settled >= 4 && episodesTotal >= 60) {
    const cost = project.seasons.reduce((sum, row) => sum + seasonEpisodeCost(show, row) * row.episodes, 0);
    show.offers.push({ id: `lib_${++state.seq}`, kind: "syndication", buyer: "Rerun syndication", amount: Math.round((cost * 0.9) / 10_000) * 10_000, throughSeason: value.through, expires: addWeeks(state.date, 10) });
  }
  const best = Math.max(...show.offers.map((row) => row.amount));
  note(state, "money", `Streaming services want ${project.title}`, `Season ${value.through} is in the books. The best bid is ${usd(best)}. They stay open for ten weeks.`, `/shows/${show.id}`);
  if (project.cancelled || project.seasons.some((row) => row.renewal === "cancelled" || row.renewal === "finale")) show.stage = "ended";
}

function tickRunning(state: GameState): void {
  const now = absWeek(state.date);
  for (const show of state.ownShows ?? []) {
    if ((show.stage !== "running" && show.stage !== "ended") || !show.projectId) continue;
    const project = state.projects.find((row) => row.id === show.projectId);
    if (!project) continue;
    show.paidWeeks ??= {};
    show.adsCounted ??= {};
    let ads = 0;
    for (const season of project.seasons) {
      const start = absWeek(season.shootStart);
      const weeks = Math.max(1, season.shootWeeks);
      if (now >= start && now < start + weeks && now - start >= (show.paidWeeks[season.number] ?? 0)) {
        show.paidWeeks[season.number] = now - start + 1;
        const cost = Math.round((seasonEpisodeCost(show, season) * season.episodes) / weeks);
        const licence = Math.round((seasonLicence(show, season) * season.episodes) / weeks);
        book(state, -cost, `Production · ${project.title} S${season.number}`, "production");
        book(state, licence, `Network licence · ${project.title} S${season.number}`, "series");
        show.totals.spent += cost;
        show.totals.licence += licence;
      }
      const counted = show.adsCounted[season.number] ?? 0;
      if (season.viewership.length > counted) {
        for (let i = counted; i < season.viewership.length; i++) ads += Math.round(season.viewership[i]! * 0.12 * 0.35);
        show.adsCounted[season.number] = season.viewership.length;
      }
    }
    if (ads > 0) {
      book(state, ads, `Ad revenue share · ${project.title}`, "series");
      show.totals.ads += ads;
    }
    settleSeasons(state, show, project);
    show.offers = show.offers.filter((row) => cmpDate(row.expires, state.date) >= 0);
  }
}

export function tickOwnShows(state: GameState): void {
  if (!state.ownShows?.length) return;
  tickPilots(state);
  tickRunning(state);
}

export function sellLibraryRights(input: GameState, id: string, offerId: string): ActionResult {
  const state = clone(input);
  const show = find(state, id);
  const offer = show?.offers.find((row) => row.id === offerId);
  if (!show || !offer) return fail(state, "That offer has gone.");
  if (cmpDate(offer.expires, state.date) < 0) return fail(state, "That offer has run out.");
  const project = state.projects.find((row) => row.id === show.projectId);
  book(state, offer.amount, `${offer.kind === "syndication" ? "Syndication" : "Streaming rights"} · ${project?.title ?? showTitle(show)} · ${offer.buyer}`, "series");
  show.totals.sales += offer.amount;
  if (offer.kind === "syndication") show.syndicated = true;
  else show.soldThrough = offer.throughSeason;
  show.offers = show.offers.filter((row) => row.id !== offerId && !(offer.kind === "streaming" && row.kind === "streaming"));
  return ok(state, `${offer.buyer} paid ${usd(offer.amount)}.`, `/shows/${id}`);
}

/** Recasting is only possible while no season is being shot or aired. */
export function canRecast(state: GameState, project: Project): boolean {
  const last = project.seasons[project.seasons.length - 1];
  if (!last || project.cancelled || last.renewal === "cancelled" || last.renewal === "finale") return false;
  return cmpDate(state.date, last.shootStart) < 0;
}

export function addShowCast(input: GameState, id: string, personId: number, role: RoleType, seasons: number): ActionResult {
  const state = clone(input);
  const show = find(state, id);
  const project = state.projects.find((row) => row.id === show?.projectId);
  if (!show || !project) return fail(state, "That show is not on air.");
  if (!canRecast(state, project)) return fail(state, "The cast can only change between seasons, before the next shoot starts.");
  const client = state.clients.find((row) => row.personId === personId && row.agency === "player" && row.contract);
  if (!client) return fail(state, "Only your own signed clients can be cast.");
  if (project.cast.some((member) => member.personId === personId && member.active && !member.writtenOut)) return fail(state, `${client.name} is already in it.`);
  if (project.cast.filter((member) => member.active && !member.writtenOut).length >= MAX_CAST) return fail(state, `Room for ${MAX_CAST} leads. Take someone out first.`);
  const season = project.seasons[project.seasons.length - 1]!;
  const clash = scheduleConflict(state, personId, season.prepStart, addWeeks(season.shootStart, season.shootWeeks - 1), project.id);
  if (clash) return fail(state, `${client.name} is not free. ${clash.message}`);
  const kind: RoleType = role === "Lead" ? "Lead" : "Series Regular";
  const fee = castQuote(client, kind, show.format, season.episodes);
  const rng = sideRng(state, 990 + state.seq);
  const member = castFromClient(client, kind, project.cast.length + 1, fee * season.episodes, 0, characterName(rng));
  member.episodeFee = fee;
  member.episodes = season.episodes;
  member.blocks = [fullSeasonBlock(season)];
  member.seasonNumber = season.number;
  member.commissionRate = client.contract?.commission;
  const run = clamp(Math.round(seasons), 1, 7);
  member.seriesDeal = { style: run > 1 ? "guaranteed" : "single", seasons: run, seasonsServed: 1, annualBump: 0.06, episodeFee: fee, role: kind };
  project.cast.push(member);
  show.cast.push({ personId, name: client.name, role: kind, episodeFee: fee, seasons: run });
  return ok(state, `${client.name} joins ${project.title} at ${usd(fee)} an episode${run > 1 ? `, signed for ${run} seasons` : ""}.`, `/shows/${id}`);
}

export function dropShowCast(input: GameState, id: string, personId: number): ActionResult {
  const state = clone(input);
  const show = find(state, id);
  const project = state.projects.find((row) => row.id === show?.projectId);
  if (!show || !project) return fail(state, "That show is not on air.");
  if (!canRecast(state, project)) return fail(state, "The cast can only change between seasons, before the next shoot starts.");
  const member = project.cast.find((row) => row.personId === personId && row.active && !row.writtenOut);
  if (!member) return fail(state, "They are not in the show.");
  const season = project.seasons[project.seasons.length - 1]!;
  const buyout = cancellationBuyout(member.seriesDeal, season.episodes);
  if (buyout > state.agency.cash) return fail(state, `Buying out their contract costs ${usd(buyout)}. Cash does not cover it.`);
  if (buyout > 0) {
    book(state, -buyout, `Contract buyout · ${member.name} · ${project.title}`, "series");
    show.totals.spent += buyout;
  }
  member.writtenOut = true;
  member.active = false;
  member.exit = "Replaced by the producers";
  member.lastSeason = Math.max(1, season.number - 1);
  show.cast = show.cast.filter((slot) => slot.personId !== personId);
  const client = state.clients.find((row) => row.personId === personId && row.agency === "player");
  if (client) client.loyalty = clamp(client.loyalty - 4, 1, 99);
  return ok(state, `${member.name} is out of ${project.title}${buyout > 0 ? `. The buyout cost ${usd(buyout)}` : ""}.`, `/shows/${id}`);
}

export function showForecast(show: OwnShow, bid: { episodes: number; licenceRatio: number }): { cost: number; licence: number; deficit: number } {
  const cost = episodeCost(show) * bid.episodes;
  const licence = Math.round(cost * bid.licenceRatio);
  return { cost, licence, deficit: Math.max(0, cost - licence) };
}

/** Used by the rest of the game when a season is scheduled: own shows keep their gaps. */
export function ownShowOf(state: GameState, project: Project): OwnShow | undefined {
  return project.ownShowId ? find(state, project.ownShowId) : undefined;
}
