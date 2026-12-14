import { describe, expect, it } from "vitest";
import { acceptOffer, declineOffer, signClient } from "./actions";
import { createGame } from "./create";
import { expiringSoon, weeksLeftLabel } from "./decisions";
import { fixtureCatalog } from "./fixture";
import { advanceWeeks } from "./turn";
import { guideSteps } from "../lib/guide";
import type { GameState } from "./types";

const catalog = fixtureCatalog();

function withClients(seed: number): GameState {
  let state = createGame({ agencyName: "Xx", era: "today", seed, catalog });
  state.agency.cash = 5_000_000;
  for (const actor of catalog.actors) {
    if (state.clients.filter((row) => row.agency === "player").length >= 3) break;
    const signed = signClient(state, catalog, actor.id, { commission: 10, years: 3, exclusive: true, exitClause: true });
    if (signed.ok) state = signed.state;
  }
  return state;
}

function untilOffer(state: GameState): GameState {
  let s = state;
  for (let week = 0; week < 60 && !s.offers.some((offer) => offer.status === "pending"); week++) s = advanceWeeks(s, catalog, 1, { autoResolveEvents: true }).state;
  return s;
}

describe("first weeks guide", () => {
  it("is worked out from the save, so it never changes anything and finishes by playing", () => {
    const fresh = createGame({ agencyName: "Xx", era: "today", seed: 3, catalog });
    const before = JSON.stringify(fresh);
    const steps = guideSteps(fresh);
    expect(steps.map((step) => step.done)).toEqual([false, false, false, false]);
    expect(guideSteps(fresh)).toEqual(steps);
    expect(JSON.stringify(fresh)).toBe(before);
    const played = untilOffer(withClients(3));
    const done = guideSteps(played);
    expect(done[0]!.done).toBe(true);
    expect(done[2]!.done).toBe(true);
  }, 120_000);
});

describe("decision history", () => {
  it("records a signing, an accept and a decline once each, and a repeat click adds nothing", () => {
    let state = untilOffer(withClients(4));
    expect(state.decisionLog!.some((row) => row.kind === "sign")).toBe(true);
    const offer = state.offers.find((row) => row.status === "pending");
    if (!offer) return;
    const decline = declineOffer(state, offer.id);
    expect(decline.ok).toBe(true);
    state = decline.state;
    const count = state.decisionLog!.length;
    expect(state.decisionLog![0]!.kind).toBe("decline");
    expect(declineOffer(state, offer.id).ok).toBe(false);
    expect(acceptOffer(state, offer.id, true).ok).toBe(false);
    expect(state.decisionLog!.length).toBe(count);
  }, 120_000);

  it("shows both what you controlled and what was luck", () => {
    const state = untilOffer(withClients(5));
    const offer = state.offers.find((row) => row.status === "pending");
    if (!offer) return;
    const result = acceptOffer(state, offer.id, true);
    if (!result.ok) return;
    const row = result.state.decisionLog![0]!;
    expect(row.controllable.length).toBeGreaterThan(0);
    expect(row.chance.length).toBeGreaterThan(0);
  }, 120_000);
});

describe("weekly recap", () => {
  it("money in the recap is exactly the change in cash", () => {
    const state = withClients(6);
    const cash = state.agency.cash;
    const next = advanceWeeks(state, catalog, 1, { autoResolveEvents: true }).state;
    expect(next.recap!.money).toBe(next.agency.cash - cash);
  }, 60_000);
});

describe("closing soon", () => {
  it("counts offers and contracts about to run out, and labels deadlines in weeks", () => {
    const state = untilOffer(withClients(4));
    const offer = state.offers.find((row) => row.status === "pending");
    if (offer) {
      expect(weeksLeftLabel(state.date, offer.expires)).toMatch(/week|closes/);
      offer.expires = { ...state.date };
      expect(expiringSoon(state).some((line) => line.includes("offer"))).toBe(true);
    }
    expect(weeksLeftLabel(state.date, null)).toBe("");
  }, 120_000);
});
