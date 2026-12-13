import { describe, expect, it } from "vitest";
import { createGame } from "./create";
import { directorRate, offerDirectingJobs } from "./directing";
import { fixtureCatalog } from "./fixture";
import { addWeeks } from "./schedule";

const catalog = fixtureCatalog();

describe("directing offers for top directors", () => {
  it("includes tentpoles, paid far above a studio film", () => {
    const state = createGame({ agencyName: "Envelope", era: "today", seed: 41, catalog });
    const client = state.clients[0]!;
    client.agency = "player";
    client.contract = { commission: 10, start: { ...state.date }, termYears: 3, exclusive: false, exitClause: false };
    client.primaryFocus = "Director";
    client.directorAcclaim = 95;
    const tiers = new Set<string>();
    const start = { ...state.date };
    for (let week = 0; week < 400; week++) {
      state.date = addWeeks(start, week);
      offerDirectingJobs(state, catalog);
      for (const event of state.events) {
        if (event.type !== "directing_job" || event.resolved) continue;
        const film = state.projects.find((row) => row.id === event.projectId);
        if (film) tiers.add(film.budgetTier);
        event.resolved = "directing_pass";
      }
    }
    expect(tiers.has("tentpole")).toBe(true);
    expect(directorRate("tentpole", 95)).toBeGreaterThan(directorRate("studio", 95) * 2);
  });
});
