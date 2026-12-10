import { describe, expect, it } from "vitest";
import { acceptOffer, signClient } from "@/engine/actions";
import { createGame } from "@/engine/create";
import { fixtureCatalog } from "@/engine/fixture";
import { spawnFilm } from "@/engine/generate";
import { addWeeks } from "@/engine/schedule";
import { advanceWeeks } from "@/engine/turn";
import type { Offer } from "@/engine/types";
import { directedFilms, jobRecords } from "./profile";

describe("client record", () => {
  it("lists a signed job with its pay, then its results once it opens", () => {
    const catalog = fixtureCatalog();
    let state = createGame({ agencyName: "Record House", era: "today", seed: 11, catalog });
    let personId = 0;
    for (const person of catalog.actors) {
      const result = signClient(state, catalog, person.id, { commission: 10, years: 4, exclusive: true, exitClause: true });
      if (result.ok) { state = result.state; personId = person.id; break; }
    }
    const client = state.clients.find((row) => row.personId === personId)!;
    const film = spawnFilm(state, catalog, { forceTier: "studio", openFor: { client, role: "Lead", billing: 1 }, excludePeople: new Set([personId]) })!;
    if (!state.projects.includes(film)) state.projects.push(film);
    const offer = {
      id: "off_rec", projectId: film.id, personId, role: "Lead", character: "Sam", fee: 2_000_000, billing: 1,
      backend: 0, backendStyle: "none", bonuses: [], prestige: 60, risk: 40, feeWhy: "", prestigeWhy: "", riskWhy: "",
      scriptNote: "", expires: addWeeks(state.date, 4), status: "pending", walkAwayFee: 3_000_000, walkAwayBackend: 0, minBilling: 1,
      studio: film.studio, kind: "film",
    } as unknown as Offer;
    state.offers.push(offer);
    const character = film.openRole!.character;
    expect(jobRecords(state, personId).filter((job) => job.projectId === film.id)).toHaveLength(0);
    const accepted = acceptOffer(state, offer.id, true);
    expect(accepted.ok).toBe(true);
    state = accepted.state;
    const booked = jobRecords(state, personId).find((job) => job.projectId === film.id)!;
    expect(booked).toMatchObject({ role: "Lead", character, salary: 2_000_000, yourCut: 200_000, gross: null, result: null });
    for (let week = 0; week < 150 && !state.projects.find((row) => row.id === film.id)!.totalGross; week++) {
      state = advanceWeeks(state, catalog, 1, { autoResolveEvents: true }).state;
    }
    const released = jobRecords(state, personId).find((job) => job.projectId === film.id)!;
    expect(released.gross).toBeGreaterThan(0);
    expect(released.result).toBeTruthy();
    const director = state.projects.find((row) => row.id === film.id)!.directorId;
    if (director) expect(directedFilms(state, director).map((row) => row.projectId)).toContain(film.id);
  });
});
