import { describe, expect, it } from "vitest";
import { breakHold, endBreak, onBreak, startBreak } from "./breaks";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { absWeek } from "./schedule";
import { advanceWeeks } from "./turn";

const catalog = fixtureCatalog();
const fresh = (seed: number) => {
  const state = createGame({ agencyName: "Envelope", era: "today", seed, catalog });
  state.agency.cash = 5_000_000;
  const client = state.clients[0]!;
  client.agency = "player";
  client.contract = { commission: 10, start: { ...state.date }, termYears: 3, exclusive: false, exitClause: false };
  return { state, client };
};

describe("client breaks", () => {
  it("starts now when nothing is booked and stops new offers until it ends", () => {
    const { state, client } = fresh(21);
    const res = startBreak(state, client.personId, 12);
    expect(res.ok).toBe(true);
    let s = res.state;
    expect(onBreak(s, client.personId)).toBe(true);
    const hold = breakHold(s, client.personId)!;
    expect(absWeek(hold.end) - absWeek(hold.start)).toBe(12);
    const offersBefore = s.offers.filter((o) => o.personId === client.personId).length;
    for (let i = 0; i < 10; i++) s = advanceWeeks(s, catalog, 1, { autoResolveEvents: true }).state;
    expect(s.offers.filter((o) => o.personId === client.personId).length).toBe(offersBefore);
  });

  it("can be ended early and clears when it runs out", () => {
    const { state, client } = fresh(22);
    let s = startBreak(state, client.personId, 4).state;
    s = endBreak(s, client.personId).state;
    expect(onBreak(s, client.personId)).toBe(false);
    s = startBreak(s, client.personId, 4).state;
    for (let i = 0; i < 6; i++) s = advanceWeeks(s, catalog, 1, { autoResolveEvents: true }).state;
    expect(breakHold(s, client.personId)).toBeUndefined();
    expect(s.inbox.some((row) => row.title.includes("back from their break"))).toBe(true);
  });

  it("starts the week after the last booked job", () => {
    const { state, client } = fresh(23);
    state.holds.push({ id: "hold_x", personId: client.personId, start: { ...state.date, week: state.date.week + 2 }, end: { ...state.date, week: state.date.week + 9 }, reason: "A shoot", kind: "personal" });
    const res = startBreak(state, client.personId, 8);
    expect(res.ok).toBe(true);
    const hold = breakHold(res.state, client.personId)!;
    expect(absWeek(hold.start)).toBe(absWeek(state.date) + 10);
    expect(absWeek(hold.end) - absWeek(hold.start)).toBe(8);
  });

  it("refuses while an offer is waiting for the client", () => {
    const { state, client } = fresh(24);
    let s = state;
    for (let i = 0; i < 80 && !s.offers.some((o) => o.personId === client.personId && o.status === "pending"); i++) s = advanceWeeks(s, catalog, 1, { autoResolveEvents: true }).state;
    expect(s.offers.some((o) => o.personId === client.personId && o.status === "pending")).toBe(true);
    expect(startBreak(s, client.personId, 8).ok).toBe(false);
  });
});
