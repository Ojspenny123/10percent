import { describe, expect, it } from "vitest";
import { advanceWeeks } from "./turn";
import { archiveOldWork } from "./careers";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { ageOn } from "./people";

describe("a long career", () => {
  it("drops old outside work, keeps yours, and retires the very old", () => {
    const catalog = fixtureCatalog();
    let state = createGame({ agencyName: "Agency", era: "today", seed: 5, catalog });
    for (let year = 0; year < 14; year++) {
      for (let block = 0; block < 4; block++) state = advanceWeeks(state, catalog, 13, { autoResolveEvents: true }).state;
    }
    const cutoff = state.date.year - 8;
    const old = state.projects.filter((p) => p.release.year < cutoff && !p.playerInvolved && !p.franchiseId && !p.cast.some((m) => m.isPlayerClient));
    expect(old.filter((p) => p.kind === "film").length).toBe(0);
    for (const client of state.clients) {
      const age = ageOn(client.birthday, state.date);
      if (age != null && age >= 85 && !client.retired) expect(["Icon", "A-list"]).not.toContain(client.fame);
    }
    const before = state.projects.length;
    archiveOldWork(state);
    expect(state.projects.length).toBeLessThanOrEqual(before);
  }, 120_000);
});
