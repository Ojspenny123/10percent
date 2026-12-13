import { takings } from "@/engine/box-office";
import { seriesHistory } from "@/engine/career";
import { absWeek, formatDate, phaseAt } from "@/engine/schedule";
import { franchiseFilms, franchiseOf } from "@/engine/franchise-continuity";
import { seriesRun, type SeriesRun } from "@/engine/series-runs";
import type { CatalogPerson, Client, GameState, Project } from "@/engine/types";
import { directorPoints, directorRatings } from "@/engine/directing";
import { backendBook } from "@/lib/backend-money";

/** One job on a client's record: the deal they signed and how the work did. */
export type JobRecord = {
  projectId: string;
  title: string;
  /** "Released 5 Jun 2027", or when it is due. */
  released: string;
  type: string;
  role: string;
  character: string;
  genre: string;
  salary: number;
  points: number;
  /** Your commission, or null when the job was not booked through you. */
  yourCut: number | null;
  status: string;
  budget: number;
  /** Worldwide gross for a film, once it has opened. */
  gross: number | null;
  /** Average viewers for the latest aired season of a series. */
  viewers: number | null;
  critics: number | null;
  audience: number | null;
  result: string | null;
  /** Set for a film that belongs to a franchise they are part of. */
  franchise: { id: string; title: string; number: number } | null;
  /** Seasons, episodes and how it ended, for TV. */
  run: SeriesRun | null;
};

function words(value: string): string {
  const spaced = value.replace(/_/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

function releaseLine(project: Project, state: GameState): string {
  const date = formatDate(project.release);
  if (project.cancelled) return `Was due ${date}`;
  return absWeek(project.release) <= absWeek(state.date) ? `Released ${date}` : `Due ${date}`;
}

function filmResult(project: Project, state: GameState): string | null {
  if (project.totalGross && takings(project, state.date).running) return "In cinemas";
  return project.profitLabel ?? null;
}

export function jobRecords(state: GameState, personId: number): JobRecord[] {
  const client = state.clients.find((row) => row.personId === personId);
  const series = new Map(seriesHistory(state, personId).map((row) => [row.projectId, row]));
  const backend = backendBook(state).filter((row) => row.personId === personId);
  const rows: { start: number; record: JobRecord }[] = [];
  const locks = new Map((client?.franchises ?? []).map((lock) => [lock.id, lock.title]));
  // A franchise is one they are signed to, or one they have made more than one film in.
  const franchiseTag = (project: Project) => {
    if (project.kind !== "film") return null;
    const id = franchiseOf(project);
    const mine = franchiseFilms(state, id).filter((film) => film.cast.some((member) => member.personId === personId));
    if (!locks.has(id) && mine.length < 2) return null;
    return { id, title: locks.get(id) ?? mine[0]!.title, number: project.sequelNumber };
  };
  for (const project of state.projects) {
    const member = project.cast.find((row) => row.personId === personId);
    if (!member) continue;
    const dropped = project.cancelled || member.writtenOut;
    const salary = series.get(project.id)?.earnings ?? member.fee;
    const rate = member.commissionRate ?? client?.contract?.commission;
    const paidBackend = backend.find((row) => row.projectId === project.id)?.paid ?? 0;
    const yourCut = member.isPlayerClient && !dropped && rate != null ? Math.round((salary * rate) / 100) + paidBackend : null;
    const season = [...project.seasons].reverse().find((row) => row.viewership.length > 0);
    const hasPoints = member.backend > 0 && member.backendStyle !== "none";
    rows.push({
      start: absWeek(project.prepStart),
      record: {
        projectId: project.id,
        title: project.title,
        released: releaseLine(project, state),
        type: project.kind === "film" ? "Film" : "Series",
        role: member.role,
        character: member.character,
        genre: project.genres.slice(0, 2).join(", "),
        salary,
        points: hasPoints ? member.backend : 0,
        yourCut,
        status: project.cancelled ? "Cancelled" : member.writtenOut ? "Written out" : phaseAt(project, state.date).label,
        budget: project.budget,
        gross: project.kind === "film" && project.totalGross ? takings(project, state.date).total : null,
        viewers: season ? Math.round(season.viewership.reduce((sum, value) => sum + value, 0) / season.viewership.length) : null,
        franchise: franchiseTag(project),
        run: project.kind === "series" ? seriesRun(state, project, member) : null,
        critics: project.criticScore ?? null,
        audience: project.audienceScore ?? null,
        result: project.kind === "film" ? filmResult(project, state) : season && season.renewal !== "pending" ? words(season.renewal) : null,
      },
    });
  }
  return rows.sort((a, b) => b.start - a.start).map((row) => row.record);
}

export type FranchiseRecord = {
  id: string;
  title: string;
  character: string;
  films: JobRecord[];
  /** Sequels they are signed to that have not been offered yet. */
  held: { number: number; prep: string; fee: number }[];
  gross: number;
};

export function franchiseRecords(state: GameState, personId: number, jobs: JobRecord[] = jobRecords(state, personId)): FranchiseRecord[] {
  const client = state.clients.find((row) => row.personId === personId);
  const ids = new Set([...jobs.flatMap((job) => (job.franchise ? [job.franchise.id] : [])), ...(client?.franchises ?? []).map((lock) => lock.id)]);
  return [...ids].map((id) => {
    const lock = client?.franchises.find((row) => row.id === id);
    const films = jobs.filter((job) => job.franchise?.id === id).sort((a, b) => a.franchise!.number - b.franchise!.number);
    return {
      id,
      title: lock?.title ?? films[0]?.franchise?.title ?? "Franchise",
      character: films[0]?.character ?? "",
      films,
      held: (lock?.films ?? []).filter((film) => film.status === "held").map((film) => ({ number: film.number, prep: formatDate(film.prep), fee: film.fee })),
      gross: films.reduce((sum, film) => sum + (film.gross ?? 0), 0),
    };
  });
}

export type DirectedFilm = { projectId: string; title: string; released: string; genre: string; budget: number; gross: number | null; critics: number | null; result: string | null; stars: string;
  /** Set when the film is part of a franchise: which one, and which film in it. */
  franchise: { id: string; title: string; number: number } | null;
  /** They wrote it as well as directing it. */
  wrote: boolean;
  /** Their directing deal when you represent them. */
  deal: { fee: number; feeCut: number; paid: boolean; points: number; pointsPay: number; pointsCut: number; commission: number } | null };

function dealFor(state: GameState, project: Project, personId: number): DirectedFilm["deal"] {
  const deal = project.clientDirector;
  const client = state.clients.find((row) => row.personId === personId && row.agency === "player" && row.contract);
  if (!deal || deal.personId !== personId || !client?.contract) return null;
  const commission = client.contract.commission;
  const points = deal.points ?? directorPoints(directorRatings(client).acclaim, project.id);
  const pointsPay = Math.round((project.totalGross ?? 0) * points / 100);
  return { fee: deal.fee, feeCut: Math.round(deal.fee * commission / 100), paid: deal.paid, points, pointsPay, pointsCut: Math.round(pointsPay * commission / 100), commission };
}

/** Films and series in this game that name them as director. */
export function directedFilms(state: GameState, personId: number): DirectedFilm[] {
  return state.projects
    .filter((project: Project) => project.directorId === personId && !project.cancelled)
    .sort((a, b) => absWeek(b.release) - absWeek(a.release))
    .map((project) => ({
      projectId: project.id,
      title: project.title,
      released: releaseLine(project, state),
      genre: project.genres.slice(0, 2).join(", "),
      budget: project.budget,
      gross: project.totalGross ? takings(project, state.date).total : null,
      critics: project.criticScore ?? null,
      result: filmResult(project, state),
      stars: project.cast.filter((member) => !member.writtenOut).slice(0, 2).map((member) => member.name).join(", "),
      franchise: directedFranchiseTag(state, project),
      wrote: Boolean(project.writtenByDirector && project.writerName === project.directorName),
      deal: dealFor(state, project, personId),
    }));
}

function directedFranchiseTag(state: GameState, project: Project): DirectedFilm["franchise"] {
  if (project.kind !== "film") return null;
  const id = franchiseOf(project);
  const films = franchiseFilms(state, id).filter((film) => !film.cancelled);
  if (films.length < 2 && project.sequelNumber <= 1) return null;
  return { id, title: films[0]?.title ?? project.title, number: project.sequelNumber };
}

export type DirectorFranchise = { id: string; title: string; films: { projectId: string; title: string; number: number; director: string; byThem: boolean; released: string; gross: number | null }[]; gross: number };

/** Every franchise they have directed in, with all its films, so sequels made by others show too. */
export function directorFranchises(state: GameState, personId: number): DirectorFranchise[] {
  const ids = new Set<string>();
  for (const project of state.projects) if (project.kind === "film" && !project.cancelled && project.directorId === personId && directedFranchiseTag(state, project)) ids.add(franchiseOf(project));
  return [...ids].map((id) => {
    const films = franchiseFilms(state, id).filter((film) => !film.cancelled).map((film) => ({
      projectId: film.id,
      title: film.title,
      number: film.sequelNumber,
      director: film.directorName,
      byThem: film.directorId === personId,
      released: releaseLine(film, state),
      gross: film.totalGross ? takings(film, state.date).total : null,
    }));
    return { id, title: films[0]?.title ?? "Franchise", films, gross: films.reduce((sum, film) => sum + (film.gross ?? 0), 0) };
  });
}

export type Attribute = { label: string; value: number; why: string; change?: number };

const within = (value: number) => Math.round(Math.max(15, Math.min(96, value)));

/** The same sums the engine uses when it hires a director, plus anything the client has earned since. */
export function directingAttributes(person: CatalogPerson | undefined, client: Client | undefined): Attribute[] {
  const acclaim = client?.directorAcclaim ?? (person ? Math.max(20, within((person.avgRating - 4) * 20 + 10)) : null);
  const pull = client?.directorPull ?? (person ? within(Math.log10(person.popularity + 1) * 34) : null);
  const out: Attribute[] = [];
  if (acclaim != null) out.push({ label: "Acclaim", value: acclaim, why: "How critics rate their directing." });
  if (pull != null) out.push({ label: "Pull", value: pull, why: "How much their name sells a film." });
  if (client?.directorReliability != null) out.push({ label: "Reliability", value: client.directorReliability, why: "Rises with each finished picture, falls after a flop." });
  return out;
}

export function actingAttributes(client: Client): { group: string; rows: Attribute[] }[] {
  const { stats, statWhy } = client;
  const then = client.marks?.[0]?.v;
  const groups: { group: string; rows: Attribute[] }[] = [
    { group: "Craft", rows: [
      { label: "Talent", value: stats.talent, why: statWhy.talent },
      { label: "Range", value: stats.range, why: statWhy.range },
      { label: "Reputation", value: stats.reputation, why: statWhy.reputation },
    ] },
    { group: "Commercial", rows: [
      { label: "Star power", value: stats.starPower, why: statWhy.starPower },
      { label: "Marketability", value: stats.marketability, why: statWhy.marketability },
      { label: "Buzz", value: stats.buzz, why: statWhy.buzz },
    ] },
    { group: "Screen", rows: [
      { label: "Film star power", value: client.filmStar, why: "Pulling power in cinemas." },
      { label: "TV star power", value: client.tvStar, why: "Pulling power on television." },
      { label: "Film prestige", value: client.filmPrestige, why: "Standing among film makers." },
      { label: "TV prestige", value: client.tvPrestige, why: "Standing in television." },
    ] },
  ];
  if (!then) return groups;
  return groups.map(({ group, rows }) => ({ group, rows: rows.map((row) => ({ ...row, change: then[row.label] == null ? 0 : row.value - then[row.label]! })) }));
}
