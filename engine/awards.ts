import { bumpRep } from "./actions";
import { AWARD_SHOW_LIST, type AwardLevel, type AwardShow } from "./award-shows";
import { livingActors, makeTitle } from "./generate";
import { ageOn, clamp, fameFromStar, seedStats } from "./people";
import { absWeek } from "./schedule";
import type { AwardNominee, CastMember, Catalog, Client, GameState, Project, Season } from "./types";

/** A nominee with the score voters start from. */
type Entry = AwardNominee & { score: number };
export type AwardCategory = { category: string; level: AwardLevel; medium?: "film" | "tv"; nominees: Entry[] };

const INDIE = new Set(["micro-indie", "indie"]);
const SMALL_FILM = new Set(["micro-indie", "indie", "mid"]);
const GENRE_AWARD = new Set(["Sci-Fi", "Science Fiction", "Fantasy", "Horror", "Action", "Superhero"]);
/** Voters at the serious shows are slow to reward these. */
const LIGHT = new Set(["Comedy", "Romantic Comedy", "Action", "Horror", "Animation", "Family", "Superhero"]);

/** The score a piece of work has to reach to be nominated at all. */
const BAR: Record<AwardLevel, number> = { top: 66, major: 65, small: 60 };
/** However far ahead someone is, the night can still go the other way. */
const CEILING: Record<AwardLevel, number> = { top: 0.45, major: 0.5, small: 0.6 };

/** 0 to 1, fixed by the words given. Used instead of the game's dice so that awards never shift them. */
function roll(...parts: (string | number)[]): number {
  let h = 2166136261;
  for (const char of parts.join("|")) h = Math.imul(h ^ char.charCodeAt(0), 16777619);
  h = Math.imul(h ^ (h >>> 15), 2246822507);
  h = Math.imul(h ^ (h >>> 13), 3266489909);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function eligibleFilms(state: GameState): Project[] {
  return state.projects.filter((p) => p.kind === "film" && p.ended && !p.cancelled && p.release.year === state.date.year - 1 && (p.criticScore ?? 0) > 0);
}

/** Each season is judged once by each show: the Emmys run autumn to summer, everyone else by calendar year. */
function eligibleSeries(state: GameState, show: AwardShow): { project: Project; season: Season }[] {
  const night = absWeek({ year: state.date.year, week: show.week });
  const cutoff = night - show.notice;
  return state.projects.flatMap((project) => {
    if (project.kind !== "series" || project.cancelled && project.seasons.every((s) => s.viewership.length === 0)) return [];
    const season = [...project.seasons].reverse().find((s) => {
      if (s.viewership.length === 0) return false;
      if (show.id !== "emmys") return s.premiere.year === state.date.year - 1;
      const at = absWeek(s.premiere);
      return at >= cutoff - 52 && at < cutoff;
    });
    return season ? [{ project, season }] : [];
  });
}

/** How good this one performance was: the same at every show, whatever the film around it. */
function spark(state: GameState, projectId: string, personId: number | string): number {
  return 25 + roll(state.seed, "performance", projectId, personId) * 75;
}

function filmScore(state: GameState, project: Project): number {
  return (project.criticScore ?? 50) * 0.4 + project.prestige * 0.28 + project.scriptQuality * 0.17 + spark(state, project.id, "picture") * 0.15;
}

function performance(state: GameState, project: Project, member: CastMember, critic: number): number {
  if (project.kind === "series") return member.talent * 0.33 + critic * 0.37 + spark(state, project.id, member.personId) * 0.3;
  return member.talent * 0.28 + critic * 0.24 + project.prestige * 0.16 + project.scriptQuality * 0.1 + spark(state, project.id, member.personId) * 0.22;
}

/** What each show likes. */
function taste(show: string, project: Project, member?: CastMember): number {
  const critic = project.criticScore ?? 50;
  const light = project.genres.some((genre) => LIGHT.has(genre));
  if (show === "oscars") return (project.prestige - 65) * 0.1 - (light ? 5 : 0);
  if (show === "bafta") return (project.scriptQuality - 65) * 0.12 - (light ? 3 : 0);
  if (show === "critics") return (critic - 70) * 0.18 - (light ? 3 : 0);
  if (show === "globes") return ((member?.starPower ?? 60) - 60) * 0.1;
  if (show === "sag") return ((member?.talent ?? 70) - 70) * 0.18;
  return 0;
}

/** Keeps each person once, at their best, then the five strongest that clear the bar. */
function shortlist(entries: Entry[], bar: number): Entry[] {
  const seen = new Set<string>();
  return entries
    .filter((entry) => entry.score >= bar)
    .sort((a, b) => b.score - a.score)
    .filter((entry) => {
      const key = String(entry.personId ?? entry.projectId);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    })
    .slice(0, 5);
}

type Rival = { kind: "person"; gender?: number; young?: boolean } | { kind: "film" } | { kind: "show" } | { kind: "director" };

/**
 * Fills a thin field with the season's other talked-about work, which has no page of its own.
 * The same contenders turn up at every show that year.
 */
function contenders(state: GameState, catalog: Catalog, category: string, rival: Rival, have: Entry[], bar: number): Entry[] {
  const out = [...have];
  if (out.length >= 5) return out;
  const mine = new Set(state.clients.filter((c) => c.agency === "player").map((c) => c.personId));
  const people = rival.kind === "director"
    ? catalog.directors
    : rival.kind === "person"
      ? livingActors(catalog, state.date)
          .filter((p) => !mine.has(p.id) && (rival.gender === undefined || p.gender === rival.gender))
          .filter((p) => !rival.young || (ageOn(p.birthday, state.date) ?? 99) < 32)
          .filter((p) => rival.young || seedStats(p).stats.talent >= 70)
      : [];
  const taken = new Set(out.map((entry) => entry.personId));
  for (let place = 0; out.length < 5 && place < 40; place++) {
    const season = `${state.seed}|${state.date.year - 1}|${category}|${place}`;
    const dice = { s: Math.floor(roll(season, "title") * 4294967295) || 1 };
    const title = makeTitle(dice, "Drama", new Set(state.projects.map((p) => p.title)));
    const score = bar + 2 + roll(season, "score") * 14;
    if (rival.kind === "film" || rival.kind === "show") {
      out.push({ projectId: "", name: title, title, score });
      continue;
    }
    const person = people[Math.floor(roll(season, "who") * people.length)];
    if (!person) break;
    if (taken.has(person.id)) continue;
    taken.add(person.id);
    if (rival.kind === "director") out.push({ projectId: "", name: person.name, title, score });
    else out.push({ projectId: "", personId: person.id, name: person.name, title, score });
  }
  return out;
}

function performers(state: GameState, films: { project: Project; season?: Season }[], roles: string[], show: string): (Entry & { track: CastMember["awardTrack"]; member: CastMember })[] {
  return films.flatMap(({ project, season }) =>
    project.cast
      .filter((member) => roles.includes(member.role) && !member.writtenOut && !(season && member.missed?.includes(season.number)))
      .map((member) => ({
        projectId: project.id,
        personId: member.personId,
        name: member.name,
        title: project.title,
        track: member.awardTrack,
        member,
        score: performance(state, project, member, season?.criticScore ?? project.criticScore ?? 50) + taste(show, project, member),
      })),
  );
}

const LEAD = ["Lead", "Co-lead"];
const SUPPORT = ["Supporting"];
const TV_LEAD = ["Lead", "Co-lead", "Series Regular"];
const TV_SUPPORT = ["Supporting", "Recurring", "Guest Star"];

/** The field for every category a show hands out, in the order the night runs: the biggest last. */
export function buildCategories(state: GameState, catalog: Catalog, show: AwardShow): AwardCategory[] {
  const out: AwardCategory[] = [];
  const bar = BAR[show.level];
  let medium: "film" | "tv" = "film";
  const add = (category: string, entries: Entry[], rival: Rival, level: AwardLevel = show.level, floor = bar) => {
    const field = contenders(state, catalog, category, rival, shortlist(entries, floor), floor);
    if (field.length > 1) out.push({ category, level, medium, nominees: field.map(({ projectId, personId, name, title, score }) => ({ projectId, personId, name, title, score: Math.round(score * 10) / 10 })) });
  };
  const gendered = (prefix: string, rows: ReturnType<typeof performers>) => {
    add(`${prefix} Actor`, rows.filter((r) => r.track === "actor"), { kind: "person", gender: 2 });
    add(`${prefix} Actress`, rows.filter((r) => r.track === "actress"), { kind: "person", gender: 1 });
    // Performers who are not on either track still have somewhere to compete.
    const open = rows.filter((r) => r.track === "open" && r.score >= bar);
    if (open.length) add(`${prefix} Performance`, open, { kind: "person" });
  };

  const films = show.kind === "film" || show.kind === "film_tv" ? eligibleFilms(state) : [];
  const asWork = films.map((project) => ({ project }));
  const picture = (list: Project[], score = (p: Project) => filmScore(state, p) + taste(show.id, p)) =>
    list.map((p) => ({ projectId: p.id, name: p.title, title: p.title, score: score(p) }));
  const director = films.map((p) => ({
    projectId: p.id,
    personId: p.directorId ?? undefined,
    name: p.directorName,
    title: p.title,
    score: (p.criticScore ?? 50) * 0.35 + p.directorAcclaim * 0.35 + p.prestige * 0.15 + spark(state, p.id, "director") * 0.15 + taste(show.id, p),
  }));

  const directedSeries = (list: { project: Project; season: Season }[]) =>
    list.map(({ project, season }) => ({
      projectId: project.id,
      personId: project.directorId ?? undefined,
      name: project.directorName,
      title: project.title,
      score: (season.criticScore ?? project.criticScore ?? 50) * 0.4 + project.directorAcclaim * 0.35 + project.prestige * 0.1 + spark(state, project.id, "director") * 0.15,
    }));
  if (show.id === "dga") {
    add("Outstanding Director, Film", director, { kind: "director" });
    medium = "tv";
    add("Outstanding Director, Series", directedSeries(eligibleSeries(state, show)), { kind: "director" });
    return out;
  }
  if (show.id === "spirit" || show.id === "gotham") {
    const pool = films.filter((p) => (show.id === "spirit" ? INDIE : SMALL_FILM).has(p.budgetTier)).map((project) => ({ project }));
    const floor = BAR.small - 4;
    if (show.id === "spirit") add("Best Supporting Performance", performers(state, pool, SUPPORT, show.id), { kind: "person" }, "small", floor);
    else add("Breakthrough Performer", performers(state, pool, [...LEAD, ...SUPPORT], show.id).filter((r) => r.member.starPower < 55), { kind: "person", young: true }, "small", floor - 4);
    add(show.id === "spirit" ? "Best Lead Performance" : "Outstanding Lead Performance", performers(state, pool, LEAD, show.id), { kind: "person" }, "small", floor);
    add("Best Feature", picture(pool.map((p) => p.project)), { kind: "film" }, "small", floor);
  } else if (show.id === "peoples") {
    const crowd = (p: Project) => (p.audienceScore ?? 50) * 0.6 + spark(state, p.id, "crowd") * 0.4;
    const favourites = performers(state, asWork, LEAD, show.id).map((r) => ({
      ...r,
      score: r.member.starPower * 0.45 + (films.find((p) => p.id === r.projectId)?.audienceScore ?? 50) * 0.35 + spark(state, r.projectId, r.personId!) * 0.2,
    }));
    add("Favourite Actor", favourites.filter((r) => r.track === "actor"), { kind: "person", gender: 2 });
    add("Favourite Actress", favourites.filter((r) => r.track === "actress"), { kind: "person", gender: 1 });
    medium = "tv";
    add("Favourite TV Show", eligibleSeries(state, show).map(({ project, season }) => ({ projectId: project.id, name: project.title, title: project.title, score: (season.audienceScore ?? project.audienceScore ?? 50) * 0.6 + spark(state, project.id, "crowd") * 0.4 })), { kind: "show" });
    medium = "film";
    add("Favourite Movie", picture(films, crowd), { kind: "film" });
  } else if (show.id === "saturn") {
    const genre = films.filter((p) => p.genres.some((g) => GENRE_AWARD.has(g)));
    add("Best Genre Performance", performers(state, genre.map((project) => ({ project })), [...LEAD, ...SUPPORT], show.id), { kind: "person" }, "small", BAR.small - 6);
    add("Best Genre Film", picture(genre), { kind: "film" }, "small", BAR.small - 6);
  } else {
    if (films.length) {
      gendered("Best Supporting", performers(state, asWork, SUPPORT, show.id));
      if (show.id === "bafta") {
        add("Rising Star", performers(state, asWork, [...LEAD, ...SUPPORT], show.id).filter((r) => r.member.starPower < 55), { kind: "person", young: true }, "small", BAR.small - 8);
      }
      if (show.id !== "sag") add("Best Director", director, { kind: "director" });
      gendered("Best Lead", performers(state, asWork, LEAD, show.id));
      if (show.id !== "sag") add("Best Picture", picture(films), { kind: "film" });
    }
    if (show.kind === "tv" || show.kind === "film_tv") {
      medium = "tv";
      const series = eligibleSeries(state, show);
      const tv = show.kind === "tv" ? "Best" : "Best TV";
      gendered(`${tv} Supporting`, performers(state, series, TV_SUPPORT, show.id));
      if (show.kind === "tv") {
        // The TV nights, like the real ones, judge comedy and drama leads apart.
        const comedy = series.filter(({ project }) => project.format === "sitcom");
        const drama = series.filter(({ project }) => project.format !== "sitcom");
        gendered("Best Comedy Lead", performers(state, comedy, TV_LEAD, show.id));
        gendered("Best Drama Lead", performers(state, drama, TV_LEAD, show.id));
        add("Best Directing, Series", directedSeries(series), { kind: "director" });
      } else {
        gendered(`${tv} Lead`, performers(state, series, TV_LEAD, show.id));
      }
      if (show.id !== "sag") {
        for (const [label, formats] of [
          ["Best Comedy Series", ["sitcom"]],
          ["Best Limited Series", ["limited", "miniseries", "anthology"]],
          ["Best Drama Series", ["ongoing_drama", "streaming"]],
        ] as const) {
          const rows = series
            .filter(({ project }) => (formats as readonly string[]).includes(project.format ?? ""))
            .map(({ project, season }) => ({ projectId: project.id, name: project.title, title: project.title, score: (season.criticScore ?? project.criticScore ?? 50) * 0.75 + spark(state, project.id, season.number) * 0.25 + Math.min(5, project.fycSpend / 300_000) }));
          add(label, rows, { kind: "show" });
        }
      }
    }
  }
  return out;
}

/** What has built up since the nominations: campaigns, a winning streak, and voters' memories. */
function mood(state: GameState, show: AwardShow, category: AwardCategory, entry: Entry): number {
  let extra = 0;
  const project = entry.projectId ? state.projects.find((p) => p.id === entry.projectId) : undefined;
  if (project) extra += Math.min(5, project.fycSpend / 300_000);
  const same = (nominee: AwardNominee) => (entry.personId != null ? nominee.personId === entry.personId : nominee.name === entry.name);
  let streak = 0;
  let wonLately = false;
  let passedOver = 0;
  for (const award of state.awards) {
    if (award.year < state.date.year - 8) continue;
    const at = award.nominees.findIndex(same);
    if (at < 0) continue;
    const won = at === award.winnerIndex;
    if (award.year === state.date.year && won) streak += 1;
    if (award.ceremonyId === show.id && show.level === "top") {
      if (won && award.year >= state.date.year - 3) wonLately = true;
      if (!won) passedOver += 1;
      if (won) passedOver = -99;
    }
  }
  extra += Math.min(4, streak * 2);
  if (category.level === "top") extra += (wonLately ? -8 : 0) + (passedOver >= 2 ? 4 : 0);
  return extra;
}

/** Each nominee's chance of winning: better work is likelier, never certain. */
export function odds(scores: number[], level: AwardLevel): number[] {
  const best = Math.max(...scores);
  const weights = scores.map((score) => Math.exp((score - best) / 7));
  const total = weights.reduce((sum, w) => sum + w, 0);
  const shares = weights.map((w) => w / total);
  const ceiling = Math.max(CEILING[level], 1 / scores.length);
  const top = shares.indexOf(Math.max(...shares));
  const over = shares[top]! - ceiling;
  if (over <= 0) return shares;
  const rest = 1 - shares[top]!;
  return shares.map((share, i) => (i === top ? ceiling : share + (rest > 0 ? (over * share) / rest : over / (scores.length - 1))));
}

const GAINS: Record<AwardLevel, { star: number; buzz: number; talent: number; loyalty: number; rep: number; nomBuzz: number; nomRep: number }> = {
  top: { star: 7, buzz: 18, talent: 2, loyalty: 6, rep: 4, nomBuzz: 8, nomRep: 1 },
  major: { star: 3, buzz: 10, talent: 1, loyalty: 3, rep: 2, nomBuzz: 5, nomRep: 1 },
  small: { star: 1, buzz: 5, talent: 0, loyalty: 1, rep: 1, nomBuzz: 2, nomRep: 0 },
};

/** Wins as fame counts them. Prizes won before the levels existed keep their old full weight. */
export function awardWeight(client: Client): number {
  return client.awards.reduce((sum, award) => sum + (award.result !== "won" ? 0 : award.level === "small" ? 0.2 : award.level === "major" ? 0.5 : 1), 0);
}

function grant(state: GameState, personId: number, ceremony: string, category: string, level: AwardLevel, result: "nominated" | "won", projectTitle: string): void {
  const client = state.clients.find((c) => c.personId === personId);
  if (!client) return;
  client.awards.unshift({ ceremony, category, result, year: state.date.year, projectTitle, level });
  const gain = GAINS[level];
  const yours = client.agency === "player";
  if (result === "nominated") {
    client.stats.buzz = clamp(client.stats.buzz + gain.nomBuzz, 1, 99);
    if (/Direct/.test(category)) client.directorAcclaim = clamp((client.directorAcclaim ?? client.directingAptitude ?? 40) + 1, 1, 99);
    if (yours && gain.nomRep) bumpRep(state, gain.nomRep);
    return;
  }
  client.stats.starPower = clamp(client.stats.starPower + gain.star, 1, 99);
  client.stats.buzz = clamp(client.stats.buzz + gain.buzz, 1, 99);
  client.stats.talent = clamp(client.stats.talent + gain.talent, 1, 99);
  client.loyalty = clamp(client.loyalty + gain.loyalty, 1, 99);
  client.mood = "Thrilled";
  client.fame = fameFromStar(client.stats.starPower, awardWeight(client));
  client.statWhy.starPower = `${ceremony} win for ${category} lifted star power.`;
  if (/Direct/.test(category)) {
    const before = { acclaim: client.directorAcclaim ?? client.directingAptitude ?? 40, pull: client.directorPull ?? 40 };
    client.directorAcclaim = clamp(before.acclaim + gain.star * 2, 1, 99);
    client.directorPull = clamp(before.pull + gain.star * 2, 1, 99);
  }
  if (yours) bumpRep(state, gain.rep);
}

function note(state: GameState, title: string, body: string, href: string): void {
  state.inbox.unshift({ id: `in_${++state.seq}`, date: { ...state.date }, kind: "award", title, body, href, read: false, resolved: false });
}

const clientIds = (state: GameState) => new Set(state.clients.filter((c) => c.agency === "player").map((c) => c.personId));

/** Your clients, and your clients' films, among some nominees. */
function isYours(state: GameState, nominee: AwardNominee, mine = clientIds(state)): boolean {
  if (nominee.personId != null) return mine.has(nominee.personId);
  return Boolean(nominee.projectId && state.projects.find((p) => p.id === nominee.projectId)?.playerInvolved);
}

function announce(state: GameState, show: AwardShow, categories: AwardCategory[]): void {
  const mine = clientIds(state);
  const lines = categories.flatMap((c) => c.nominees.filter((n) => n.personId != null && mine.has(n.personId)).map((n) => `${n.name}, ${c.category} (${n.title})`));
  if (!lines.length || show.kind === "razzie") return;
  note(state, `${show.short} nominations: ${lines.length} for your clients`, `${lines.join("; ")}. The night is in ${show.notice} weeks, and campaigns still count.`, "/awards");
}

function razzieCategories(state: GameState): AwardCategory[] {
  const bombs = eligibleFilms(state)
    .filter((p) => (p.criticScore ?? 100) < 45 || p.profitLabel === "bomb" || p.profitLabel === "flop")
    .sort((a, b) => (a.criticScore ?? 50) - (b.criticScore ?? 50))
    .slice(0, 5);
  return bombs.length ? [{ category: "Worst Picture", level: "small", nominees: bombs.map((p) => ({ projectId: p.id, name: p.title, title: p.title, score: 100 - (p.criticScore ?? 50) })) }] : [];
}

function categoriesFor(state: GameState, catalog: Catalog, show: AwardShow): AwardCategory[] {
  return show.kind === "razzie" ? razzieCategories(state) : buildCategories(state, catalog, show);
}

function holdNight(state: GameState, catalog: Catalog, show: AwardShow): void {
  const year = state.date.year;
  const announced = state.nominations?.find((round) => round.ceremonyId === show.id && round.year === year);
  // A save that was already past the announcement gets its field on the night.
  const categories = announced?.categories ?? categoriesFor(state, catalog, show);
  state.nominations = (state.nominations ?? []).filter((round) => round !== announced);
  const mine = clientIds(state);
  let involved = false;
  for (const category of categories) {
    const scores = category.nominees.map((entry) => entry.score + mood(state, show, category, entry));
    const chances = odds(scores, category.level);
    let draw = roll(state.seed, "winner", show.id, year, category.category);
    let winnerIndex = 0;
    while (winnerIndex < chances.length - 1 && draw >= chances[winnerIndex]!) draw -= chances[winnerIndex++]!;
    const nominees = category.nominees.map(({ projectId, personId, name, title }) => ({ projectId, personId, name, title }));
    const winner = nominees[winnerIndex]!;
    state.awards.unshift({ id: `aw_${++state.seq}`, ceremonyId: show.id, ceremony: show.name, year, category: category.category, nominees, winnerIndex, level: category.level, medium: category.medium });
    if (show.kind !== "razzie") {
      nominees.forEach((nominee, index) => {
        if (nominee.personId != null) grant(state, nominee.personId, show.name, category.category, category.level, index === winnerIndex ? "won" : "nominated", nominee.title);
      });
    }
    involved ||= nominees.some((nominee) => isYours(state, nominee, mine));
    if (show.kind !== "razzie" && !isYours(state, winner, mine)) creditRival(state, winner, category.level, show.name, category.category);
    if (category === categories[categories.length - 1]) {
      state.news.unshift({ id: `news_${++state.seq}`, date: { ...state.date }, headline: `${show.name}: ${winner.name} wins ${category.category}`, body: nominees.map((n) => n.title).join(" · ") });
    }
  }
  if (!categories.length) return;
  // The big nights are always worth a look. Smaller ones only when someone of yours is in the room.
  if (involved || show.level === "top" || (show.level === "major" && show.kind !== "razzie")) {
    state.nights = [{ ceremonyId: show.id, name: show.name, year, week: state.date.week, yours: involved }, ...(state.nights ?? [])];
  }
}

/** When someone else's client wins, their agency gets the credit, and the bigger the prize the more it moves the league. */
function creditRival(state: GameState, winner: AwardNominee, level: AwardLevel, show: string, category: string): void {
  const client = winner.personId != null ? state.clients.find((c) => c.personId === winner.personId) : undefined;
  const rival = client?.agency === "rival" && client.rivalId ? state.rivals.find((r) => r.id === client.rivalId) : undefined;
  if (!rival) return;
  rival.awards = (rival.awards ?? 0) + 1;
  const bump = level === "top" ? 2 : level === "major" ? 1 : 0;
  if (bump) rival.reputation = Math.min(96, (rival.reputation ?? 40) + bump);
  if (level === "top") state.news.unshift({ id: `news_${++state.seq}`, date: { ...state.date }, headline: `${rival.name} takes ${show}`, body: `${winner.name} won ${category}. ${rival.name} is celebrating.` });
}

/** What your side took home on a night, for the notice you get whether or not you watched. */
export function nightSummary(state: GameState, ceremonyId: string, year: number): string {
  const mine = clientIds(state);
  const records = state.awards.filter((a) => a.ceremonyId === ceremonyId && a.year === year);
  const wins = records.flatMap((a) => {
    const winner = a.nominees[a.winnerIndex];
    return winner && isYours(state, winner, mine) ? [`${winner.name} won ${a.category}${winner.title === winner.name ? "" : ` for ${winner.title}`}`] : [];
  });
  if (wins.length) return `${wins.join(". ")}.`;
  const nominated = records.some((a) => a.nominees.some((n) => isYours(state, n, mine)));
  return nominated ? "No wins for your side this time." : "Nobody of yours was in the running.";
}

/** Marks a night as dealt with and, if you had someone there, files the result in the inbox. */
export function closeNight(state: GameState, ceremonyId: string, year: number): string {
  const night = state.nights?.find((n) => n.ceremonyId === ceremonyId && n.year === year);
  if (!night) return "";
  state.nights = state.nights!.filter((n) => n !== night);
  const summary = nightSummary(state, ceremonyId, year);
  if (night.yours) note(state, `${night.name} ${year}: results`, summary, `/awards/night?c=${ceremonyId}&y=${year}`);
  return `${night.name}: ${summary}`;
}

/** Run once a week: reports nights left unwatched, announces nominations, and holds ceremonies. */
export function tickAwards(state: GameState, catalog: Catalog): void {
  for (const night of [...(state.nights ?? [])]) {
    if (night.year !== state.date.year || night.week !== state.date.week) closeNight(state, night.ceremonyId, night.year);
  }
  for (const show of AWARD_SHOW_LIST) {
    if (show.week - show.notice === state.date.week) {
      const categories = categoriesFor(state, catalog, show);
      if (categories.length) {
        state.nominations = [...(state.nominations ?? []).filter((r) => r.ceremonyId !== show.id), { ceremonyId: show.id, name: show.name, year: state.date.year, categories }];
        announce(state, show, categories);
      }
    }
    if (show.week !== state.date.week) continue;
    const key = `${show.id}:${state.date.year}`;
    if (state.ceremoniesRun.includes(key)) continue;
    state.ceremoniesRun.push(key);
    holdNight(state, catalog, show);
  }
}

/** A festival jury can single out your client's performance. */
export function festivalPrize(state: GameState, catalog: Catalog, festivalId: string, festival: string, project: Project): string | null {
  const member = project.cast.find((c) => c.isPlayerClient && LEAD.includes(c.role) && !c.writtenOut);
  if (!member) return null;
  const score = member.talent * 0.5 + project.scriptQuality * 0.2 + project.directorAcclaim * 0.1 + spark(state, project.id, member.personId) * 0.2;
  if (score < 68 || roll(state.seed, "jury", festivalId, project.id) > 0.35) return null;
  const category = member.awardTrack === "actress" ? "Best Actress" : member.awardTrack === "actor" ? "Best Actor" : "Best Performance";
  const entry = { projectId: project.id, personId: member.personId, name: member.name, title: project.title, score };
  const gender = member.awardTrack === "actress" ? 1 : member.awardTrack === "actor" ? 2 : undefined;
  const nominees = contenders(state, catalog, `${festivalId}|${category}`, { kind: "person", gender }, [entry], 64).map(({ projectId, personId, name, title }) => ({ projectId, personId, name, title }));
  state.awards.unshift({ id: `aw_${++state.seq}`, ceremonyId: festivalId, ceremony: festival, year: state.date.year, category, nominees, winnerIndex: 0, level: "small" });
  grant(state, member.personId, festival, category, "small", "won", project.title);
  return `${member.name} won ${category}`;
}
