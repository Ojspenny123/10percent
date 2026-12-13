import { describe, expect, it } from "vitest";
import { agencyGoals } from "./goals";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";

describe("agency goals", () => {
  it("gives a new game a year plan and a legacy list", () => {
    const state = createGame({ agencyName: "Agency", era: "today", seed: 3, catalog: fixtureCatalog() });
    const goals = agencyGoals(state);
    expect(goals.filter((g) => g.span === "year").length).toBe(3);
    expect(goals.filter((g) => g.span === "legacy").length).toBeGreaterThan(3);
    for (const g of goals) expect(g.progress).toBeGreaterThanOrEqual(0);
    expect(goals.find((g) => g.id === "major")!.done).toBe(false);
  });
});
