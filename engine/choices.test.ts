import { describe, expect, it } from "vitest";
import { applyEventChoice, signClient } from "./actions";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import type { GameState } from "./types";

const catalog = fixtureCatalog();

function withEvent(choice: string, edit: (state: GameState) => void = () => {}, signed = true) {
  let state = createGame({ agencyName: "Paper Lantern", era: "today", seed: 5, catalog });
  const personId = catalog.actors.find((actor) => !state.clients.some((client) => client.personId === actor.id))!.id;
  if (signed) state = signClient(state, catalog, personId, { commission: 10, years: 4, exclusive: true, exitClause: true }).state;
  state.events.unshift({ id: "evt_t", type: "scandal", personId, date: { ...state.date }, expires: { year: state.date.year + 1, week: 1 }, title: "Event", body: "", choices: [{ id: choice, label: "Go", hint: "" }] });
  edit(state);
  const result = applyEventChoice(state, "evt_t", choice);
  return { ...result, personId };
}

describe("choices do what they say", () => {
  it("makes a publicist matter", () => {
    const without = withEvent("spin");
    const withOne = withEvent("spin", (state) => state.agency.staff.push({ id: "p", role: "publicist", level: 1, name: "Pat" } as GameState["agency"]["staff"][number]));
    const reputation = (result: typeof without) => result.state.clients.find((row) => row.personId === result.personId)!.stats.reputation;
    expect(reputation(withOne)).toBeGreaterThan(reputation(without));
  });

  it("says so when a directing job cannot be paid for", () => {
    const result = withEvent("direct_back", (state) => (state.agency.cash = 10));
    expect(result.message).toContain("did not happen");
    expect(result.state.agency.cash).toBe(10);
  });

  it("only wins a bidding war for an agency that is big enough", () => {
    const star = (reputation: number) =>
      withEvent("bid_match", (state) => {
        state.agency.reputation = reputation;
        const id = state.events[0]!.personId!;
        const base = state.clients[0]!;
        state.clients = state.clients.filter((row) => row.personId !== id);
        state.clients.push({ ...base, personId: id, name: "Big Name", fame: "A-list", agency: "unsigned", contract: null });
      }, false);
    const small = star(5);
    expect(small.message).toContain("went to the rival anyway");
    const big = star(90);
    expect(big.state.clients.find((row) => row.personId === big.personId)!.agency).toBe("player");
  });
});
