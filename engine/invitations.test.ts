import { describe, expect, it } from "vitest";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { advanceWeeks } from "./turn";
import { openDecisions, openInvitations } from "./v7";

const catalog = fixtureCatalog();

describe("invitations", () => {
  it("do not hold up the week, and lapse when left", () => {
    const state = createGame({ agencyName: "Paper Lantern", era: "today", seed: 9, catalog });
    const client = state.clients[0]!;
    client.agency = "player";
    client.contract = { commission: 10, start: { ...state.date }, termYears: 3, exclusive: true, exitClause: true };
    state.talkInvites = [{ id: "talk_1", personId: client.personId, showId: "kimmel", date: { ...state.date }, status: "pending" }];
    expect(openInvitations(state).some((row) => row.id === "talk_1")).toBe(true);
    expect(openDecisions(state).some((row) => row.id === "talk_1")).toBe(false);
    let next = state;
    for (let week = 0; week < 3; week++) next = advanceWeeks(next, catalog, 1, { autoResolveEvents: true }).state;
    expect(next.talkInvites!.find((row) => row.id === "talk_1")!.status).toBe("declined");
  }, 30_000);
});
