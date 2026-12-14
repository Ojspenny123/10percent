/** Screenwriters: invented, signable, and behind the script on every film. */
import { book } from "./actions";
import { scriptNote } from "./copy";
import { nextId } from "./generate";
import { NAMES } from "./newcomers";
import { clamp } from "./people";
import { chance, int, makeRng, next, pick, type RngState } from "./rng";
import { absWeek, addWeeks, cmpDate, formatDate } from "./schedule";
import type { ActionResult, BudgetTier, Client, GameState, Project, Writer } from "./types";

/** Invented writers are numbered from here, clear of actors and directors. */
export const WRITER_FROM = 800_000_000;
const GENRES = ["Drama", "Comedy", "Action", "Thriller", "Horror", "Romance", "Sci-Fi", "Crime"];
const PLACES = ["uk", "us", "ng", "kr", "in", "br", "fr", "au"] as const;
const NATIONS: Record<(typeof PLACES)[number], string> = { uk: "United Kingdom", us: "USA", ng: "Nigeria", kr: "South Korea", in: "India", br: "Brazil", fr: "France", au: "Australia" };
export const WRITER_CAP = 8;

function seedOf(text: string): number {
  let hash = 17;
  for (let i = 0; i < text.length; i++) hash = (hash * 31 + text.charCodeAt(i)) % 1_000_003;
  return hash;
}

function sideRng(state: GameState, salt: number): RngState {
  return makeRng((Math.imul(state.seed || 1, 2654435761) + salt * 7919 + 13) >>> 0 || 1);
}

function makeWriter(state: GameState, rng: RngState, year: number): Writer {
  const place = pick(rng, PLACES);
  const bank = NAMES[place]!;
  const gender = next(rng) < 0.5 ? 1 : 2;
  const taken = new Set((state.writers ?? []).map((row) => row.name));
  let name = "";
  for (let tries = 0; tries < 40 && (!name || taken.has(name)); tries++) name = `${pick(rng, bank.first[gender - 1]!)} ${pick(rng, bank.last)}`;
  const craft = clamp(int(rng, 24, 68) + (next(rng) < 0.14 ? int(rng, 14, 30) : 0), 20, 96);
  const first = pick(rng, GENRES);
  const second = pick(rng, GENRES.filter((genre) => genre !== first));
  state.writersInvented = (state.writersInvented ?? 0) + 1;
  return {
    id: WRITER_FROM + state.writersInvented,
    name,
    gender,
    birthday: `${year - int(rng, 26, 62)}-0${int(rng, 1, 9)}-15`,
    nationality: NATIONS[place],
    craft,
    pull: clamp(Math.round(craft * 0.5 + int(rng, 0, 38)), 5, 95),
    genres: [first, second],
    agency: "unsigned",
    contract: null,
    loyalty: 55,
    joined: year,
    credits: [],
  };
}

/** The pool is made on first use, so older saves have writers too. It does not touch the game's own dice. */
export function ensureWriters(state: GameState): Writer[] {
  if (state.writers) return state.writers;
  const rng = sideRng(state, 4242);
  state.writers = [];
  for (let i = 0; i < 40; i++) state.writers.push(makeWriter(state, rng, state.date.year));
  return state.writers;
}

export const isWriterId = (id: number | null | undefined): boolean => id != null && id >= WRITER_FROM && id < WRITER_FROM + 100_000_000;

export function writerRate(tier: BudgetTier, craft: number): number {
  const base = { "micro-indie": 15_000, indie: 100_000, mid: 500_000, studio: 1_500_000, tentpole: 3_500_000 }[tier];
  return Math.max(5_000, Math.round((base * (0.7 + craft / 140)) / 1000) * 1000);
}

/** Percent of the worldwide gross a writer's deal pays. */
export function writerPoints(craft: number, seed: string): number {
  const base = craft >= 85 ? 2 : craft >= 70 ? 1.2 : craft >= 55 ? 0.6 : 0.2;
  const roll = seedOf(seed) % 100;
  return Math.round(base * (roll < 20 ? 1.8 : roll < 45 ? 1.3 : 1) * 10) / 10;
}

export function writerTier(craft: number): BudgetTier {
  return craft >= 85 ? "tentpole" : craft >= 70 ? "studio" : craft >= 50 ? "mid" : craft >= 35 ? "indie" : "micro-indie";
}
const TIER_RANK: Record<BudgetTier, number> = { "micro-indie": 0, indie: 1, mid: 2, studio: 3, tentpole: 4 };

function pickWriter(state: GameState, rng: RngState, genres: string[]): Writer | null {
  const pool = ensureWriters(state);
  const weights = pool.map((writer) => (0.04 + (writer.craft / 100) ** 2) * (writer.genres.some((genre) => genres.includes(genre)) ? 1.6 : 1));
  let roll = next(rng) * weights.reduce((sum, n) => sum + n, 0);
  for (const [index, weight] of weights.entries()) {
    roll -= weight;
    if (roll <= 0) return pool[index]!;
  }
  return pool[pool.length - 1] ?? null;
}

function setScript(project: Project, quality: number): void {
  const old = project.scriptQuality;
  project.scriptQuality = clamp(Math.round(quality), 30, 96);
  project.scriptNote = scriptNote(project.scriptQuality);
  project.risk = clamp(project.risk - (project.scriptQuality - old) * 0.35);
}

/** Every film gets a writer. A good one lifts the script, a poor one drags it. A director sometimes writes their own. */
export function applyWriter(state: GameState, project: Project): void {
  if (project.historical || project.kind !== "film" || project.writerName) return;
  const rng = makeRng((seedOf(project.id) + (state.seed || 1)) >>> 0 || 1);
  if (project.directorAcclaim >= 55 && chance(rng, 0.2)) {
    const craft = clamp(Math.round(project.directorAcclaim * 0.95 + int(rng, -6, 6)), 20, 96);
    project.writtenByDirector = true;
    project.writerId = null;
    project.writerName = project.directorName;
    project.writerCraft = craft;
    setScript(project, project.scriptQuality + (craft - 60) * 0.3);
    return;
  }
  const writer = pickWriter(state, rng, project.genres);
  if (!writer) return;
  project.writerId = writer.id;
  project.writerName = writer.name;
  project.writerCraft = writer.craft;
  setScript(project, project.scriptQuality + (writer.craft - 60) * 0.3);
}

/** A client who directs a film can write it too, and takes a writing fee and points on top of the directing deal. */
export function directorTakesWriting(project: Project, client: Client, craft: number): void {
  const deal = project.clientDirector;
  if (!deal || deal.writes || (project.writtenByDirector && project.writerName === client.name)) return;
  const old = project.writerCraft ?? 60;
  project.writtenByDirector = true;
  project.writerId = null;
  project.writerName = client.name;
  project.writerCraft = craft;
  setScript(project, project.scriptQuality + (craft - old) * 0.3);
  deal.writes = true;
  deal.fee = Math.round((deal.fee * 1.4) / 1000) * 1000;
  deal.points = Math.round(((deal.points ?? 1) + 0.5) * 10) / 10;
}

// ---- Signing ----

const refuse = (state: GameState, message: string): ActionResult => ({ state, ok: false, message });

const mine = (state: GameState) => ensureWriters(state).filter((writer) => writer.agency === "player");

export function writerNeeds(writer: Writer): number {
  return Math.max(0, Math.round(writer.craft * 0.55 - 8));
}

export function signWriter(input: GameState, writerId: number, terms: { commission: number; years: number }): ActionResult {
  const state = structuredClone(input);
  const writer = ensureWriters(state).find((row) => row.id === writerId);
  if (!writer) return refuse(input, "Pick a writer.");
  if (writer.agency === "player") return refuse(input, `${writer.name} already writes for you.`);
  if (mine(state).length >= WRITER_CAP) return refuse(input, `You can look after ${WRITER_CAP} writers at once.`);
  const need = writerNeeds(writer);
  if (state.agency.reputation < need) return refuse(input, `${writer.name} wants an agency with reputation ${need}. Yours is ${state.agency.reputation}.`);
  writer.agency = "player";
  writer.contract = { commission: clamp(Math.round(terms.commission), 5, 20), start: { ...state.date }, termYears: clamp(Math.round(terms.years), 1, 5), exclusive: false, exitClause: false };
  writer.loyalty = 60;
  return { state, ok: true, message: `${writer.name} signs with you for ${writer.contract.termYears} year${writer.contract.termYears === 1 ? "" : "s"} at ${writer.contract.commission}%.`, href: `/writers/${writer.id}` };
}

export function releaseWriter(input: GameState, writerId: number): ActionResult {
  const state = structuredClone(input);
  const writer = ensureWriters(state).find((row) => row.id === writerId && row.agency === "player");
  if (!writer) return refuse(input, "They are not one of your writers.");
  writer.agency = "unsigned";
  writer.contract = null;
  return { state, ok: true, message: `${writer.name} is no longer with you.`, href: "/writers" };
}

export function contractEndOf(writer: Writer) {
  return writer.contract ? addWeeks(writer.contract.start, writer.contract.termYears * 52) : null;
}

/** Weekly: new writers arrive each January and contracts run out. */
export function tickWriters(state: GameState): void {
  const pool = ensureWriters(state);
  if (state.date.week === 1) {
    const rng = sideRng(state, 5000 + state.date.year);
    if (state.writersYear !== state.date.year) {
      state.writersYear = state.date.year;
      for (let i = 0; i < 3; i++) pool.push(makeWriter(state, rng, state.date.year));
    }
  }
  for (const writer of pool) {
    const end = contractEndOf(writer);
    if (writer.agency !== "player" || !end || cmpDate(end, state.date) > 0) continue;
    writer.agency = "unsigned";
    writer.contract = null;
    state.inbox.unshift({ id: `in_${++state.seq}`, date: { ...state.date }, kind: "system", title: `${writer.name}'s contract has ended`, body: "They are free to sign elsewhere. You can sign them again from the writers page.", href: `/writers/${writer.id}`, read: false, resolved: false });
  }
}

// ---- Jobs for your writers ----

const JOB = "writing_job";

export function offerWritingJobs(state: GameState): void {
  for (const event of state.events) {
    if (event.type !== JOB || event.resolved || cmpDate(event.expires, state.date) >= 0) continue;
    event.resolved = "writing_pass";
  }
  for (const writer of mine(state)) {
    if (state.events.some((event) => event.type === JOB && event.personId === writer.id && !event.resolved)) continue;
    const rng = sideRng(state, 6000 + (writer.id % 9973) + absWeek(state.date));
    if (!chance(rng, 0.05 + writer.craft / 1200)) continue;
    const allowed = TIER_RANK[writerTier(writer.craft)];
    const open = state.projects.filter(
      (project) =>
        project.kind === "film" && !project.cancelled && !project.historical && !project.clientWriter && !project.writtenByDirector && !project.ended &&
        cmpDate(addWeeks(state.date, 6), project.prepStart) < 0 && TIER_RANK[project.budgetTier] <= allowed + 1 && TIER_RANK[project.budgetTier] >= allowed - 2,
    );
    if (!open.length) continue;
    const film = pick(rng, open);
    const fee = writerRate(film.budgetTier, writer.craft);
    const points = writerPoints(writer.craft, `${film.id}:${writer.id}`);
    const id = nextId(state, "evt");
    const title = `Writing job: ${film.title} for ${writer.name}`;
    const body = `${film.studio} want ${writer.name} to write ${film.title}, a ${film.budgetTier} ${film.genres[0]!.toLowerCase()}. Fee $${fee.toLocaleString("en-US")} and ${points}% of the gross. Shoots from ${formatDate(film.shootStart)}.`;
    state.events.unshift({
      id,
      type: JOB,
      title,
      body,
      personId: writer.id,
      projectId: film.id,
      date: { ...state.date },
      expires: addWeeks(state.date, 3),
      choices: [
        { id: "writing_take", label: "Take the job", hint: "Their name goes on the script. Your commission lands when the shoot starts." },
        { id: "writing_pass", label: "Pass", hint: "The studio keeps its writer." },
      ],
    });
    state.inbox.unshift({ id: `in_${++state.seq}`, date: { ...state.date }, kind: "event", title, body, refId: id, href: `/dashboard#event-${id}`, read: false, resolved: false });
  }
}

export function answerWritingJob(state: GameState, writerId: number | undefined, project: Project | undefined, take: boolean): string {
  const writer = ensureWriters(state).find((row) => row.id === writerId && row.agency === "player");
  if (!take) return "You passed on it.";
  if (!writer || !project || project.cancelled || project.clientWriter || project.writtenByDirector) return "That job has gone.";
  const old = project.writerCraft ?? 60;
  project.writerId = writer.id;
  project.writerName = writer.name;
  project.writerCraft = writer.craft;
  setScript(project, project.scriptQuality + (writer.craft - old) * 0.3);
  project.clientWriter = { personId: writer.id, fee: writerRate(project.budgetTier, writer.craft), paid: false, points: writerPoints(writer.craft, `${project.id}:${writer.id}`) };
  project.playerInvolved = true;
  return `${writer.name} is writing ${project.title}. The script reads ${project.scriptQuality >= old ? "better" : "no better"} for it.`;
}

/** The writing fee is paid when the shoot starts, and your cut with it. */
export function payWriterCommission(state: GameState, project: Project): void {
  const deal = project.clientWriter;
  if (!deal || deal.paid) return;
  const writer = ensureWriters(state).find((row) => row.id === deal.personId);
  deal.paid = true;
  if (!writer?.contract) return;
  const cut = Math.round(deal.fee * (writer.contract.commission / 100));
  book(state, cut, `Writing commission · ${writer.name} · ${project.title}`, "film");
  state.lastTurn.push(`${writer.name} started writing ${project.title}. Commission $${cut.toLocaleString("en-US")}.`);
}

/** At release: the writer's record, and points if you represent them. */
export function settleWriting(state: GameState, project: Project): void {
  if (project.kind !== "film" || !project.writerName) return;
  const critic = project.criticScore ?? 50;
  const gross = project.totalGross ?? 0;
  const label = project.profitLabel;
  const strong = critic >= 68 || label === "hit" || label === "blockbuster";
  const flop = !strong && (critic < 45 || label === "flop" || label === "bomb");
  const writer = project.writerId != null ? ensureWriters(state).find((row) => row.id === project.writerId) : undefined;
  if (!writer) return;
  writer.credits.push({ projectId: project.id, title: project.title, year: state.date.year, critic, gross });
  writer.craft = clamp(writer.craft + (strong ? 2 : flop ? -2 : 0), 1, 99);
  writer.pull = clamp(writer.pull + (strong ? 3 : flop ? -2 : 0), 1, 99);
  const deal = project.clientWriter;
  if (!deal || writer.agency !== "player") return;
  writer.loyalty = clamp(writer.loyalty + (flop ? -2 : 4), 1, 99);
  const owed = Math.round((gross * deal.points) / 100);
  const bonus = Math.round((owed * (writer.contract?.commission ?? 10)) / 100 / 1000) * 1000;
  if (bonus > 0) {
    book(state, bonus, `Writing backend · ${writer.name} · ${project.title}`, "film");
    state.lastTurn.push(`${writer.name}'s ${project.title} paid ${deal.points}% writing points ($${owed.toLocaleString("en-US")}). Your commission $${bonus.toLocaleString("en-US")}.`);
  }
}
