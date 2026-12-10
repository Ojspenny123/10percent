import { describe, expect, it } from "vitest";
import { signClient } from "./actions";
import { buzzFeed } from "./buzz";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { clientFromCatalog } from "./people";
import { hallOfFame, tickRecords } from "./records";
import { addWeeks } from "./schedule";
import { advanceWeeks } from "./turn";

const terms = { commission: 10, years: 2, exclusive: true, exitClause: false };

describe("records and challenges", () => {
  it("starts a rescue with clients, little cash and a deadline", () => {
    const catalog = fixtureCatalog();
    const state = createGame({ agencyName: "Sinking", era: "today", seed: 5, catalog, challenge: "rescue" });
    expect(state.agency.cash).toBe(120_000);
    expect(state.clients.filter((client) => client.agency === "player")).toHaveLength(3);
    const later = advanceWeeks(state, catalog, 8, { autoResolveEvents: true }).state;
    expect(later.gameOver).toBe(false);
    later.date = addWeeks(later.date, 200);
    tickRecords(later);
    expect(later.challenge?.failed).toBeDefined();
  });

  it("will not sign a star in an unknowns game", () => {
    const catalog = fixtureCatalog();
    const state = createGame({ agencyName: "Fresh", era: "today", seed: 5, catalog, challenge: "unknowns" });
    state.agency.reputation = 99;
    const star = clientFromCatalog(catalog.actors[0]!, "unsigned", state.date, null);
    star.fame = "A-list";
    state.clients = [star];
    const result = signClient(state, catalog, star.personId, terms);
    expect(result.ok).toBe(false);
    expect(result.message).toContain("Unknowns only");
  });

  it("unlocks an achievement once and builds the feed and records", () => {
    const catalog = fixtureCatalog();
    const state = createGame({ agencyName: "Records", era: "today", seed: 9, catalog });
    const client = clientFromCatalog(catalog.actors[0]!, "player", state.date, null);
    client.contract = { commission: 10, start: { ...state.date }, termYears: 5, exclusive: true, exitClause: false };
    state.clients = [client];
    tickRecords(state);
    tickRecords(state);
    expect(state.achievements?.filter((row) => row.id === "first_client")).toHaveLength(1);
    const film = state.projects.find((project) => project.kind === "film" && project.cast.length > 0)!;
    Object.assign(film, { historical: false, playerInvolved: true, totalGross: 150_000_000, criticScore: 90, audienceScore: 88, release: addWeeks(state.date, -10) });
    film.cast[0]!.isPlayerClient = true;
    expect(buzzFeed(state).length).toBeGreaterThan(0);
    expect(hallOfFame(state).hits[0]?.id).toBe(film.id);
    tickRecords(state);
    expect(state.achievements?.some((row) => row.id === "hundred_million")).toBe(true);
  });
});
