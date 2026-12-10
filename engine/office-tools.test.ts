import { describe, expect, it } from "vitest";
import { book } from "./actions";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { clientFromCatalog } from "./people";
import { tickRooms } from "./rooms";
import { absWeek, formatDate, shortDate } from "./schedule";
import { advanceWeeks, moveFranchiseHolds } from "./turn";
import type { Season } from "./types";

function game() {
  const catalog = fixtureCatalog();
  const state = createGame({ agencyName: "Tools", era: "today", seed: 3, catalog });
  const client = clientFromCatalog(catalog.actors[0]!, "player", state.date, null);
  client.contract = { commission: 10, start: { ...state.date }, termYears: 3, exclusive: true, exitClause: false };
  state.clients = [client];
  return { catalog, state, client };
}

describe("office tools", () => {
  it("shows real dates", () => {
    expect(formatDate({ year: 2026, week: 1 })).toBe("1 Jan 2026");
    expect(shortDate({ year: 2026, week: 50 })).toBe("10 Dec");
  });

  it("adds commission to the client and the year", () => {
    const { state, client } = game();
    book(state, 5000, `Commission · ${client.name} · A Film`, "film");
    book(state, -2000, "Monthly rent and salaries", "overhead");
    book(state, 90000, "Emergency loan", "production");
    expect(state.books!.clients[client.personId]![state.date.year]).toBe(5000);
    expect(state.books!.years[state.date.year]).toEqual({ income: 5000, costs: 2000 });
  });

  it("gives a room a real effect and tallies it", () => {
    const { catalog, state, client } = game();
    state.agency.upgrades = ["lounge"];
    client.loyalty = 50;
    state.date = { year: 2026, week: 5 };
    state.date.week += (4 - (absWeek(state.date) % 4)) % 4;
    tickRooms(state, catalog);
    expect(client.loyalty).toBe(51);
    expect(state.roomLog!.lounge!.n).toBe(1);
  });

  it("moves a franchise hold out of the way of a returning season", () => {
    const { state, client } = game();
    state.holds = [{ id: "h1", personId: client.personId, start: { year: 2027, week: 10 }, end: { year: 2027, week: 20 }, reason: "Saga film 2", kind: "franchise", projectId: "fr_x_2" }];
    moveFranchiseHolds(state, client.personId, { prepStart: { year: 2027, week: 8 }, shootStart: { year: 2027, week: 12 }, shootWeeks: 12 } as Season);
    expect(absWeek(state.holds[0]!.start)).toBeGreaterThan(absWeek({ year: 2027, week: 23 }));
    expect(absWeek(state.holds[0]!.end) - absWeek(state.holds[0]!.start)).toBe(10);
  });

  it("summarises the last advance", () => {
    const { catalog, state } = game();
    const next = advanceWeeks(state, catalog, 2, { autoResolveEvents: true }).state;
    expect(next.recap!.money).toBe(next.agency.cash - state.agency.cash);
    expect(next.recap!.from).toEqual(state.date);
  });
});
