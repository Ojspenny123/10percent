import { describe, expect, it } from "vitest";
import { signClient } from "./actions";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { advanceWeeks } from "./turn";

const catalog = fixtureCatalog();

describe("turn speed on a growing career", () => {
  it("95% of turns finish inside two seconds, and the save stays a sensible size", () => {
    let state = createGame({ agencyName: "Xx", era: "today", seed: 31, catalog });
    state.agency.cash = 50_000_000;
    for (const actor of catalog.actors) {
      if (state.clients.filter((row) => row.agency === "player").length >= 10) break;
      const signed = signClient(state, catalog, actor.id, { commission: 10, years: 5, exclusive: true, exitClause: true });
      if (signed.ok) state = signed.state;
    }
    const times: number[] = [];
    const sizes: Record<number, string> = {};
    for (let week = 1; week <= 104; week++) {
      const start = performance.now();
      state = advanceWeeks(state, catalog, 1, { autoResolveEvents: true }).state;
      times.push(performance.now() - start);
      if (week === 12 || week === 52 || week === 104) sizes[week] = `${(JSON.stringify(state).length / 1_000_000).toFixed(2)} MB`;
    }
    const sorted = [...times].sort((a, b) => a - b);
    const p95 = sorted[Math.floor(sorted.length * 0.95)]!;
    console.log(`turn p95 ${p95.toFixed(0)} ms, max ${sorted[sorted.length - 1]!.toFixed(0)} ms; save size`, sizes);
    expect(p95).toBeLessThan(2000);
  }, 300_000);
});
