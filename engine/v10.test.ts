import { describe, expect, it } from "vitest";
import { AWARD_SHOW_LIST } from "./award-shows";
import { buildCategories } from "./awards";
import { backSmallProject, settleBacking } from "./backing";
import { createGame } from "./create";
import { directorRate } from "./directing";
import { fixtureCatalog } from "./fixture";
import { spawnFilm } from "./generate";

const catalog = fixtureCatalog();
const fresh = (seed: number) => {
  const state = createGame({ agencyName: "Envelope", era: "today", seed, catalog });
  state.agency.cash = 1_000_000;
  const client = state.clients[0]!;
  client.agency = "player";
  client.contract = { commission: 10, start: { ...state.date }, termYears: 3, exclusive: false, exitClause: false };
  return { state, client };
};

describe("backing a client's own project", () => {
  it("makes a real film with the client in the lead", () => {
    const { state, client } = fresh(11);
    const cash = state.agency.cash;
    const text = backSmallProject(state, catalog, client, "film");
    const film = state.projects.find((p) => p.backed?.personId === client.personId)!;
    expect(film).toBeTruthy();
    expect(film.kind).toBe("film");
    expect(film.cast.find((m) => m.personId === client.personId)?.role).toBe("Lead");
    expect(state.agency.cash).toBe(cash - 50_000);
    expect(text).toContain(film.title);
  });

  it("makes a short TV series, and pays back by how it is reviewed", () => {
    const { state, client } = fresh(12);
    backSmallProject(state, catalog, client, "series");
    const show = state.projects.find((p) => p.backed)!;
    expect(show.kind).toBe("series");
    expect(show.seasons[0]!.episodes).toBeLessThanOrEqual(8);
    expect(show.cast.some((m) => m.personId === client.personId)).toBe(true);
    show.seasons[0]!.criticScore = 85;
    const before = state.agency.cash;
    settleBacking(state, show);
    expect(state.agency.cash).toBe(before + 200_000);
    settleBacking(state, show);
    expect(state.agency.cash).toBe(before + 200_000);
  });

  it("refuses when the agency cannot pay", () => {
    const { state, client } = fresh(13);
    state.agency.cash = 10_000;
    expect(backSmallProject(state, catalog, client, "film")).toContain("cannot cover");
    expect(state.projects.some((p) => p.backed)).toBe(false);
  });
});

describe("director awards", () => {
  it("adds a directors night and a TV night", () => {
    const ids = AWARD_SHOW_LIST.map((s) => s.id);
    expect(ids).toContain("dga");
    expect(ids).toContain("baftatv");
  });

  it("nominates your own director by name and by person", () => {
    const { state, client } = fresh(14);
    const film = spawnFilm(state, catalog, { historical: true })!;
    film.release = { year: state.date.year - 1, week: 20 };
    film.criticScore = 90;
    film.prestige = 95;
    film.directorId = client.personId;
    film.directorName = client.name;
    film.directorAcclaim = 98;
    const dga = AWARD_SHOW_LIST.find((s) => s.id === "dga")!;
    const field = buildCategories(state, catalog, dga);
    const best = field.find((c) => c.category === "Outstanding Director, Film")!;
    expect(best.medium).toBe("film");
    expect(best.nominees.some((n) => n.personId === client.personId)).toBe(true);
  });

  it("keeps TV categories apart from film ones at a shared show", () => {
    const { state } = fresh(15);
    const globes = AWARD_SHOW_LIST.find((s) => s.id === "globes")!;
    for (const category of buildCategories(state, catalog, globes)) {
      expect(category.medium === "tv").toBe(/TV|Series/.test(category.category));
    }
  });
});

describe("directors earn more", () => {
  it("pays much more than before for a studio picture", () => {
    expect(directorRate("studio", 80)).toBeGreaterThan(5_000_000);
    expect(directorRate("indie", 50)).toBeGreaterThan(300_000);
  });
});
