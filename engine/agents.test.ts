import { describe, expect, it } from "vitest";
import { signClient } from "./actions";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { advanceWeeks } from "./turn";
import { assignAgent, hireAgent, setAgent } from "./v7";

const catalog = fixtureCatalog();

function staffed(seed: number, autonomy: "full" | "threshold") {
  let state = createGame({ agencyName: "Paper Lantern", era: "today", seed, catalog });
  state.agency.cash = 5_000_000;
  expect(hireAgent(state).ok).toBe(true);
  const agent = state.agents![0]!;
  setAgent(state, agent.id, { autonomy, feeThreshold: 50_000_000 });
  for (const actor of catalog.actors) {
    if (state.clients.filter((row) => row.agency === "player").length >= 3) break;
    const signed = signClient(state, catalog, actor.id, { commission: 10, years: 5, exclusive: true, exitClause: true });
    if (signed.ok) state = signed.state;
  }
  for (const client of state.clients.filter((row) => row.agency === "player")) assignAgent(state, client.personId, agent.id);
  return state;
}

describe("a hired agent", () => {
  it.each(["full", "threshold"] as const)("takes work as well as turning it down (%s)", (autonomy) => {
    const notes: string[] = [];
    for (const seed of [1, 2, 3]) {
      let state = staffed(seed, autonomy);
      for (let week = 0; week < 30; week++) state = advanceWeeks(state, catalog, 1).state;
      notes.push(...(state.agentNotes ?? []).map((note) => note.text));
    }
    expect(notes.filter((text) => text.includes(" took ")).length).toBeGreaterThan(0);
  }, 60_000);

  it("gets sharper when promoted", () => {
    const state = staffed(4, "full");
    const before = state.agents![0]!.judgement;
    setAgent(state, state.agents![0]!.id, { tier: "Senior" });
    expect(state.agents![0]!.judgement).toBe(Math.min(99, before + 20));
  });
});
