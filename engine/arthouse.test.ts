import { describe, expect, it } from "vitest";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { advanceWeeks } from "./turn";

const catalog = fixtureCatalog();

describe("arthouse offers", () => {
  it("still reach stars alongside the big films", () => {
    const tiers: string[] = [];
    for (const fame of ["A-list", "Icon"] as const) {
      let state = createGame({ agencyName: "Paper Lantern", era: "today", seed: 11, catalog });
      const client = state.clients[0]!;
      const id = client.personId;
      client.agency = "player";
      client.fame = fame;
      client.contract = { commission: 10, start: { ...state.date }, termYears: 10, exclusive: true, exitClause: true };
      const seen = new Set<string>();
      for (let week = 0; week < 80; week++) {
        const star = state.clients.find((row) => row.personId === id)!;
        star.fame = fame;
        star.loyalty = 90;
        state = advanceWeeks(state, catalog, 1, { autoResolveEvents: true }).state;
        for (const offer of state.offers) {
          const project = state.projects.find((row) => row.id === offer.projectId);
          if (offer.personId !== id || !project || project.kind !== "film" || seen.has(offer.id)) continue;
          seen.add(offer.id);
          tiers.push(project.budgetTier);
          if (offer.feeWhy.startsWith("An arthouse film")) expect(project.prestige).toBeGreaterThanOrEqual(70);
        }
      }
    }
    expect(tiers.filter((tier) => tier === "indie").length).toBeGreaterThan(0);
    expect(tiers.filter((tier) => tier === "studio" || tier === "tentpole").length).toBeGreaterThan(0);
    console.log(`indie ${tiers.filter((t) => t === "indie").length} of ${tiers.length}`);
  }, 60_000);
});
