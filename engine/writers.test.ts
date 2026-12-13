import { describe, expect, it } from "vitest";
import { applyEventChoice } from "./actions";
import { createGame } from "./create";
import { answerDirectorPitch, assignDirector, offerDirectorPitches } from "./directing";
import { fixtureCatalog } from "./fixture";
import { spawnFilm } from "./generate";
import { addWeeks } from "./schedule";
import { advanceWeeks } from "./turn";
import { ensureWriters, offerWritingJobs, payWriterCommission, settleWriting, signWriter, writerNeeds, writerRate } from "./writers";

const catalog = fixtureCatalog();
const fresh = (seed: number) => {
  const state = createGame({ agencyName: "Envelope", era: "today", seed, catalog });
  state.agency.cash = 5_000_000;
  return state;
};

describe("writers", () => {
  it("builds a pool of named writers without disturbing the game's dice", () => {
    const state = fresh(51);
    const before = JSON.stringify(state.rng);
    const pool = ensureWriters(state);
    expect(pool.length).toBe(40);
    expect(new Set(pool.map((row) => row.name)).size).toBe(40);
    expect(JSON.stringify(state.rng)).toBe(before);
  });

  it("gives every new film a writer, and a stronger writer lifts the script", () => {
    const state = fresh(52);
    ensureWriters(state);
    const rows: { craft: number; quality: number }[] = [];
    for (let i = 0; i < 60; i++) {
      const film = spawnFilm(state, catalog, {});
      if (!film || film.writtenByDirector) continue;
      expect(film.writerName).toBeTruthy();
      rows.push({ craft: film.writerCraft!, quality: film.scriptQuality });
    }
    const high = rows.filter((row) => row.craft >= 60);
    const low = rows.filter((row) => row.craft < 45);
    expect(high.length).toBeGreaterThan(0);
    expect(low.length).toBeGreaterThan(0);
    const avg = (list: typeof rows) => list.reduce((sum, row) => sum + row.quality, 0) / list.length;
    expect(avg(high)).toBeGreaterThan(avg(low));
  });

  it("signs a writer the agency can afford and refuses one who wants more reputation", () => {
    const state = fresh(53);
    const pool = ensureWriters(state);
    const star = [...pool].sort((a, b) => b.craft - a.craft)[0]!;
    const rookie = [...pool].sort((a, b) => a.craft - b.craft)[0]!;
    state.agency.reputation = 10;
    expect(writerNeeds(star)).toBeGreaterThan(10);
    expect(signWriter(state, star.id, { commission: 10, years: 2 }).ok).toBe(false);
    const res = signWriter(state, rookie.id, { commission: 12, years: 3 });
    expect(res.ok).toBe(true);
    const signed = res.state.writers!.find((row) => row.id === rookie.id)!;
    expect(signed.agency).toBe("player");
    expect(signed.contract?.commission).toBe(12);
  });

  it("offers a signed writer a job, takes it, pays commission at the shoot and points at release", () => {
    let state = fresh(54);
    const rookie = [...ensureWriters(state)].sort((a, b) => a.craft - b.craft)[0]!;
    state = signWriter(state, rookie.id, { commission: 10, years: 3 }).state;
    for (let i = 0; i < 12; i++) spawnFilm(state, catalog, { windowFrom: addWeeks(state.date, 200) });
    let event;
    for (let week = 0; week < 150 && !event; week++) {
      state.date = addWeeks(state.date, 1);
      offerWritingJobs(state);
      event = state.events.find((row) => row.type === "writing_job" && !row.resolved);
    }
    expect(event).toBeTruthy();
    const taken = applyEventChoice(state, event!.id, "writing_take", catalog);
    expect(taken.ok).toBe(true);
    state = taken.state;
    const film = state.projects.find((row) => row.id === event!.projectId)!;
    expect(film.clientWriter?.personId).toBe(rookie.id);
    expect(film.writerName).toBe(rookie.name);
    const cash = state.agency.cash;
    payWriterCommission(state, film);
    expect(state.agency.cash - cash).toBe(Math.round(film.clientWriter!.fee * 0.1));
    film.totalGross = 400_000_000;
    film.criticScore = 80;
    const cash2 = state.agency.cash;
    settleWriting(state, film);
    expect(state.agency.cash).toBeGreaterThan(cash2);
    expect(state.writers!.find((row) => row.id === rookie.id)!.credits.length).toBe(1);
  });

  it("prices a writer by film size and craft", () => {
    expect(writerRate("tentpole", 90)).toBeGreaterThan(writerRate("studio", 90));
    expect(writerRate("mid", 90)).toBeGreaterThan(writerRate("mid", 30));
  });
});

describe("director pitches and director-written films", () => {
  const withDirector = (seed: number) => {
    const state = fresh(seed);
    const client = state.clients[0]!;
    client.agency = "player";
    client.contract = { commission: 10, start: { ...state.date }, termYears: 3, exclusive: false, exitClause: false };
    client.primaryFocus = "Director";
    client.directorAcclaim = 92;
    return { state, client };
  };

  it("a director who writes takes a writing credit and a bigger fee", () => {
    const { state, client } = withDirector(61);
    const film = spawnFilm(state, catalog, { forceTier: "studio" })!;
    assignDirector(state, film, client, 1_000_000, { writes: true });
    expect(film.writtenByDirector).toBe(true);
    expect(film.writerName).toBe(client.name);
    expect(film.clientDirector?.writes).toBe(true);
    expect(film.clientDirector!.fee).toBeGreaterThan(1_000_000);
  });

  it("a director pitches a script, and selling it makes a film they write and direct", () => {
    const made = withDirector(62);
    let state = made.state;
    const client = made.client;
    let event;
    for (let week = 0; week < 400 && !event; week++) {
      state.date = addWeeks(state.date, 1);
      offerDirectorPitches(state, catalog);
      event = state.events.find((row) => row.type === "director_pitch" && !row.resolved);
    }
    expect(event).toBeTruthy();
    const res = applyEventChoice(state, event!.id, "pitch_sell", catalog);
    expect(res.ok).toBe(true);
    state = res.state;
    const film = state.projects.find((row) => row.id === event!.projectId)!;
    expect(film.writtenByDirector).toBe(true);
    expect(film.clientDirector?.personId).toBe(client.personId);
    void answerDirectorPitch;
  });

  it("does not hold the week up", () => {
    const { state, client } = withDirector(63);
    let s = state;
    for (let i = 0; i < 80; i++) s = advanceWeeks(s, catalog, 1, { autoResolveEvents: false }).state;
    void client;
    expect(s.date.year).toBeGreaterThanOrEqual(state.date.year);
  });
});
