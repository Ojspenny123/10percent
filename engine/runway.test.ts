import { describe, expect, it } from "vitest";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { cashRunway } from "./runway";
import { advanceWeeks } from "./turn";

const catalog = fixtureCatalog();

describe("cash runway", () => {
  it("covers the known costs, says what it assumes, and falls as cash falls", () => {
    const state = createGame({ agencyName: "Xx", era: "today", seed: 2, catalog });
    const rich = cashRunway(state);
    expect(rich.monthly).toBeGreaterThan(0);
    expect(rich.assumptions).toMatch(/no new work/);
    state.agency.cash = Math.round(state.agency.cash / 4);
    expect(cashRunway(state).weeks!).toBeLessThan(rich.weeks!);
  });
});

describe("the books balance", () => {
  it("every ledger line moves the balance by exactly its amount, over 60 turns", () => {
    let state = createGame({ agencyName: "Xx", era: "today", seed: 12, catalog });
    for (let turn = 0; turn < 60; turn++) state = advanceWeeks(state, catalog, 1, { autoResolveEvents: true }).state;
    const ledger = state.ledger;
    expect(ledger.length).toBeGreaterThan(5);
    expect(ledger[0]!.balance).toBe(state.agency.cash);
    for (let index = 0; index < ledger.length - 1; index++) expect(ledger[index]!.balance).toBe(ledger[index + 1]!.balance + ledger[index]!.amount);
  }, 180_000);
});
