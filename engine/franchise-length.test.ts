import { describe, expect, it } from "vitest";
import { createGame } from "./create";
import { considerFranchise } from "./deals";
import { fixtureCatalog } from "./fixture";
import type { Project } from "./types";

const catalog = fixtureCatalog();

describe("franchise length", () => {
  it("keeps adding films while the series does well", () => {
    const state = createGame({ agencyName: "Paper Lantern", era: "today", seed: 4, catalog });
    const client = state.clients[0]!;
    client.agency = "player";
    const lock = { id: "series_1", title: "Iron Harbour", films: [] as { number: number; prep: typeof state.date; shootWeeks: number; fee: number; status: "held" | "shot" }[] };
    client.franchises = [lock];
    const base = state.projects.find((row) => row.kind === "film")!;
    let number = 1;
    for (let tries = 0; tries < 60 && number < 9; tries++) {
      const film: Project = {
        ...base,
        id: `series_film_${tries}`,
        franchiseId: "series_1",
        sequelNumber: number,
        profitLabel: "blockbuster",
        cast: [{ ...base.cast[0]!, personId: client.personId, isPlayerClient: true, active: true, writtenOut: false, fee: 1_000_000 }],
      };
      considerFranchise(state, film);
      const next = lock.films.find((row) => row.number === number + 1);
      if (next) {
        next.status = "shot";
        number += 1;
      }
    }
    expect(number).toBeGreaterThanOrEqual(9);
  });
});
