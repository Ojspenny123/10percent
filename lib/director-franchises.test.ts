import { describe, expect, it } from "vitest";
import { createGame } from "@/engine/create";
import { fixtureCatalog } from "@/engine/fixture";
import { spawnFilm } from "@/engine/generate";
import { directedFilms, directorFranchises } from "@/lib/profile";

const catalog = fixtureCatalog();

describe("director profile", () => {
  it("tags sequels and lists every film in the franchise, including ones other directors made", () => {
    const state = createGame({ agencyName: "Envelope", era: "today", seed: 31, catalog });
    const first = spawnFilm(state, catalog, { genre: "Action" })!;
    const second = spawnFilm(state, catalog, { genre: "Action", franchiseId: first.id, sequelNumber: 2, sequelTitle: `${first.title} 2` })!;
    first.directorId = 777;
    first.directorName = "Dana Reed";
    first.totalGross = 100_000_000;
    second.directorId = 888;
    second.directorName = "Someone Else";
    second.totalGross = 150_000_000;
    state.date = { year: 2040, week: 1 };
    const mine = directedFilms(state, 777);
    expect(mine).toHaveLength(1);
    expect(mine[0]!.franchise?.number).toBe(1);
    const franchises = directorFranchises(state, 777);
    expect(franchises).toHaveLength(1);
    expect(franchises[0]!.films.map((film) => film.byThem)).toEqual([true, false]);
    expect(franchises[0]!.films[1]!.director).toBe("Someone Else");
  });
});
