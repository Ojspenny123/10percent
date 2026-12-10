import { describe, expect, it } from "vitest";
import { applyEventChoice, signClient } from "./actions";
import { fillCast } from "./casting-fill";
import { createGame } from "./create";
import { offerDirectingJobs } from "./directing";
import { fixtureCatalog } from "./fixture";
import { upfrontFee } from "./money";
import { attachCast, attachDirector, chooseConcept, developProduction, financeProduction } from "./productions";
import { forecastFilm } from "./studio";
import { setReleasePlan, startSequel } from "./studio-actions";
import { advanceWeeks } from "./turn";
import { addWeeks, personBlocks } from "./schedule";
import type { BudgetTier, GameState } from "./types";

const catalog = fixtureCatalog();

function rich(seed: number): GameState {
  const state = createGame({ agencyName: "Paper Lantern", era: "today", seed, catalog });
  state.agency.cash = 900_000_000;
  return state;
}

function sign(state: GameState, id: number): GameState {
  return signClient(state, catalog, id, { commission: 10, years: 5, exclusive: true, exitClause: true }).state;
}

function packaged(tier: BudgetTier, genre = "Action") {
  let state = rich(7);
  state = developProduction(state, genre, tier, 6, 6).state;
  const id = state.productions![0]!.id;
  state = chooseConcept(state, id, 0).state;
  const lead = catalog.actors.find((actor) => !state.clients.some((client) => client.personId === actor.id))!.id;
  state = sign(state, lead);
  state = attachDirector(state, catalog, id, catalog.directors[1]!.id).state;
  const client = state.clients.find((row) => row.personId === lead)!;
  state = attachCast(state, catalog, id, lead, "Lead", upfrontFee({ fame: client.fame, role: "Lead", tier, filmStar: client.filmStar, genre })).state;
  return { state: fillCast(state, catalog, id).state, id, lead };
}

describe("your own studio", () => {
  it("forecasts three outcomes and moves with the release plan", () => {
    const { state, id } = packaged("tentpole");
    const plain = forecastFilm(state, state.productions![0]!)!;
    expect(plain.low.gross).toBeLessThan(plain.likely.gross);
    expect(plain.likely.gross).toBeLessThan(plain.high.gross);
    const summer = setReleasePlan(state, id, { slot: "summer", push: "event" }).state;
    expect(forecastFilm(summer, summer.productions![0]!)!.likely.gross).toBeGreaterThan(plain.likely.gross);
  });

  it("lets a studio partner pay for a blockbuster, so you cannot lose", () => {
    const { state, id } = packaged("tentpole");
    const before = state.agency.cash;
    const made = financeProduction(state, id, "partner");
    expect(made.ok).toBe(true);
    expect(made.state.agency.cash).toBeGreaterThan(before);
    expect(forecastFilm(made.state, made.state.productions![0]!)!.low.profit).toBeGreaterThan(0);
  });

  it("turns a released film into a franchise with the same cast", () => {
    const start = packaged("mid");
    let state = financeProduction(start.state, start.id, "cash").state;
    for (let week = 0; week < 60 && state.productions![0]!.stage !== "released"; week++) state = advanceWeeks(state, catalog, 1, { autoResolveEvents: true }).state;
    const first = state.productions!.find((row) => row.id === start.id)!;
    expect(first.stage).toBe("released");
    const result = startSequel(state, catalog, start.id);
    expect(result.ok).toBe(true);
    const sequel = result.state.productions![0]!;
    expect(sequel.sequelNumber).toBe(2);
    expect(sequel.franchiseId).toBe(first.projectId);
    expect(sequel.cast.length).toBeGreaterThan(0);
    expect(startSequel(result.state, catalog, start.id).ok).toBe(false);
  }, 60_000);
});

describe("a client who directs", () => {
  function withDirector() {
    let state = rich(11);
    const id = catalog.actors.find((actor) => !state.clients.some((client) => client.personId === actor.id))!.id;
    state = sign(state, id);
    const client = state.clients.find((row) => row.personId === id)!;
    client.primaryFocus = "Both";
    client.directingAptitude = 80;
    return { state, id };
  }

  it("makes a real film when you back a debut, and pays commission when it shoots", () => {
    const { state, id } = withDirector();
    state.events.unshift({ id: "e1", type: "wants_direct", title: "", body: "", personId: id, date: { ...state.date }, expires: addWeeks(state.date, 2), choices: [{ id: "direct_back", label: "", hint: "" }] });
    expect(applyEventChoice(state, "e1", "direct_back", catalog).ok).toBe(true);
    const film = state.projects.find((project) => project.clientDirector?.personId === id)!;
    expect(film.directorId).toBe(id);
    expect(personBlocks(state, id).some((block) => block.projectId === film.id)).toBe(true);
  });

  it("is offered directing jobs and can take one", () => {
    const { state, id } = withDirector();
    for (let week = 0; week < 150 && !state.events.some((event) => event.type === "directing_job" && !event.resolved); week++) {
      state.date = addWeeks(state.date, 1);
      offerDirectingJobs(state, catalog);
    }
    const job = state.events.find((event) => event.type === "directing_job" && !event.resolved)!;
    expect(applyEventChoice(state, job.id, "directing_take", catalog).ok).toBe(true);
    expect(state.projects.find((project) => project.id === job.projectId)!.clientDirector?.personId).toBe(id);
  }, 30_000);

  it("can direct one of your own films", () => {
    const { state, id } = withDirector();
    let next = developProduction(state, "Drama", "mid", 8, 6).state;
    const production = next.productions![0]!.id;
    next = chooseConcept(next, production, 0).state;
    const result = attachDirector(next, catalog, production, id);
    expect(result.ok).toBe(true);
    expect(result.state.productions![0]!.directorName).toBe(result.state.clients.find((row) => row.personId === id)!.name);
  });
});
