import { describe, expect, it } from "vitest";
import { acceptOffer, declineOffer, signClient } from "./actions";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { priorityEffect } from "./priorities";
import { advanceWeeks } from "./turn";
import type { GameState } from "./types";

const catalog = fixtureCatalog();
type Policy = "conservative" | "aggressive" | "relationship";
const CHECKPOINTS = [12, 52, 104];

function play(policy: Policy, seed: number): { cash: number[]; alive: boolean } {
  let state: GameState = createGame({ agencyName: "Sim", era: "today", seed, catalog });
  for (const actor of catalog.actors) {
    if (state.clients.filter((row) => row.agency === "player").length >= 4) break;
    const signed = signClient(state, catalog, actor.id, { commission: 10, years: 3, exclusive: true, exitClause: true });
    if (signed.ok) state = signed.state;
  }
  const cash: number[] = [];
  for (let week = 1; week <= 104; week++) {
    for (const offer of state.offers.filter((row) => row.status === "pending")) {
      const client = state.clients.find((row) => row.personId === offer.personId && row.agency === "player");
      if (!client) continue;
      const effect = priorityEffect(state, client, offer, "accept");
      const take = policy === "aggressive" ? true : policy === "conservative" ? offer.risk <= 40 : (effect?.delta ?? 0) >= 0;
      const result = take ? acceptOffer(state, offer.id, true) : declineOffer(state, offer.id);
      if (result.ok) state = result.state;
    }
    state = advanceWeeks(state, catalog, 1, { autoResolveEvents: true }).state;
    if (CHECKPOINTS.includes(week)) cash.push(state.agency.cash);
    if (state.gameOver) break;
  }
  return { cash, alive: !state.gameOver };
}

describe("three ways of playing, across several seeds", () => {
  it("none of them is an obvious trap, and the results are repeatable", () => {
    const seeds = [1, 2, 3, 4, 5, 6];
    const report: Record<string, { survived: string; medianCash: number[]; topShare: string }> = {};
    for (const policy of ["conservative", "aggressive", "relationship"] as Policy[]) {
      const runs = seeds.map((seed) => play(policy, seed));
      const survived = runs.filter((run) => run.alive).length;
      const medianCash = CHECKPOINTS.map((_, index) => {
        const values = runs.map((run) => run.cash[index] ?? 0).sort((a, b) => a - b);
        return values[Math.floor(values.length / 2)]!;
      });
      const finals = runs.map((run) => Math.max(0, run.cash[2] ?? 0));
      const total = finals.reduce((sum, value) => sum + value, 0) || 1;
      report[policy] = { survived: `${survived}/${seeds.length}`, medianCash, topShare: `${Math.round((Math.max(...finals) / total) * 100)}%` };
      // No way of playing may go bust in most runs.
      expect(survived).toBeGreaterThanOrEqual(Math.ceil(seeds.length / 2));
    }
    console.log("policy simulation (weeks 12/52/104):", JSON.stringify(report));
    // The same seed and policy give the same answer.
    expect(play("relationship", 2)).toEqual(play("relationship", 2));
  }, 300_000);
});
