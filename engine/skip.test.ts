import { describe, expect, it } from "vitest";
import { dismissDecision, signClient } from "./actions";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { personBlocks } from "./schedule";
import { advanceWeeks } from "./turn";
import type { GameState } from "./types";

function withOffer(): { state: GameState; offerId: string; personId: number } {
  const catalog = fixtureCatalog();
  let state = createGame({ agencyName: "Skip House", era: "today", seed: 5, catalog });
  for (const person of catalog.actors.slice(0, 20)) {
    const result = signClient(state, catalog, person.id, { commission: 10, years: 3, exclusive: true, exitClause: true });
    if (result.ok) state = result.state;
  }
  for (let week = 0; week < 30; week++) {
    const offer = state.offers.find((row) => row.status === "pending" && state.projects.some((project) => project.id === row.projectId && project.openRole?.forPersonId === row.personId));
    if (offer) return { state, offerId: offer.id, personId: offer.personId };
    state = advanceWeeks(state, catalog, 1, { autoResolveEvents: true }).state;
  }
  throw new Error("no offer turned up");
}

describe("skipping an offer", () => {
  it("frees the client's dates, the same as declining", () => {
    const { state, offerId, personId } = withOffer();
    const projectId = state.offers.find((row) => row.id === offerId)!.projectId;
    expect(personBlocks(state, personId).some((block) => block.projectId === projectId)).toBe(true);
    const after = dismissDecision(state, offerId).state;
    expect(personBlocks(after, personId).some((block) => block.projectId === projectId)).toBe(false);
  });
});
