import { describe, expect, it } from "vitest";
import { agencyTier } from "@/engine/people";
import type { GameState } from "@/engine/types";
import { seasonGoal } from "./desk";

const at = (reputation: number) => seasonGoal({ agency: { reputation } } as GameState);

describe("season goal", () => {
  it("names the tier the engine will award at that reputation", () => {
    for (const reputation of [0, 21, 22, 39, 40, 59, 60, 79]) {
      const goal = at(reputation);
      const needed = Number(goal.detail.split(" of ")[1]);
      expect(goal.title).toContain(agencyTier(needed));
      expect(agencyTier(needed)).not.toBe(agencyTier(reputation));
      expect(goal.progress).toBeGreaterThanOrEqual(0);
      expect(goal.progress).toBeLessThan(100);
    }
  });
});
