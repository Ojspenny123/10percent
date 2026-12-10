import { describe, expect, it } from "vitest";
import { createGame } from "@/engine/create";
import { fixtureCatalog } from "@/engine/fixture";
import { agencyTallies } from "./awards";

describe("award tallies", () => {
  it("counts your nominations and wins by show, keeping Razzies out of the total", () => {
    const state = createGame({ agencyName: "Paper Lantern", era: "today", seed: 3, catalog: fixtureCatalog() });
    const client = state.clients[0]!;
    client.agency = "player";
    const mine = { projectId: "p", personId: client.personId, name: client.name, title: "A" };
    const other = { projectId: "q", personId: -1, name: "Someone", title: "B" };
    const record = (id: string, ceremonyId: string, winnerIndex: number) => ({ id, ceremonyId, ceremony: ceremonyId, year: 2027, category: "Best Actor", nominees: [mine, other], winnerIndex });
    state.awards = [record("1", "oscars", 0), record("2", "oscars", 1), record("3", "razzies", 0)];
    const all = agencyTallies(state);
    expect(all.total).toEqual({ nominations: 2, wins: 1 });
    expect(all.shows.find((show) => show.id === "oscars")).toMatchObject({ nominations: 2, wins: 1 });
    expect(agencyTallies(state, "razzies").total).toEqual({ nominations: 1, wins: 1 });
  });
});
