import { describe, expect, it } from "vitest";
import { acceptOffer, counterOffer, releaseClient, signClient } from "./actions";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { spawnFilm } from "./generate";
import { migrateBackend, scheduleTalentPay, settlePayouts } from "./productions";
import { absWeek, addWeeks } from "./schedule";
import { advanceWeeks } from "./turn";
import type { BackendStyle, BudgetTier, GameState, Offer, Project, RoleType } from "./types";

const PERSON = 4;

function deal(input: { points: number; style: BackendStyle; tier?: BudgetTier; role?: RoleType; commission?: number }) {
  const catalog = fixtureCatalog();
  let state = createGame({ agencyName: "Backend House", era: "today", seed: 11, catalog });
  state.clients = state.clients.filter((row) => row.personId !== PERSON);
  state.rivals.forEach((rival) => (rival.notableIds = []));
  state = signClient(state, catalog, PERSON, { commission: input.commission ?? 5, years: 4, exclusive: true, exitClause: false }).state;
  const client = state.clients.find((row) => row.personId === PERSON)!;
  const role = input.role ?? "Lead";
  const project = spawnFilm(state, catalog, { forceTier: input.tier ?? "studio", openFor: { client, role, billing: 1 }, excludePeople: new Set([PERSON]) })!;
  const offer = {
    id: "off_test", projectId: project.id, personId: PERSON, role, character: "Sam", fee: 1_000_000, billing: 1,
    backend: input.points, backendStyle: input.style, bonuses: [], prestige: 60, risk: 40, feeWhy: "", prestigeWhy: "", riskWhy: "",
    scriptNote: "", expires: addWeeks(state.date, 4), status: "pending", walkAwayFee: 1_300_000, walkAwayBackend: 3, minBilling: 1,
    dateFlexible: false, perkAvailable: false, perk: null, dateShiftWeeks: 0, studio: project.studio, created: { ...state.date }, pay: "flat",
  } as Offer;
  state.offers.unshift(offer);
  return { state, project };
}

function release(state: GameState, projectId: string): Project {
  const project = state.projects.find((row) => row.id === projectId)!;
  Object.assign(project, { release: { ...state.date }, domesticTotal: 200_000_000, internationalTotal: 150_000_000, totalGross: 350_000_000, weeklyGross: [90_000_000, 60_000_000, 50_000_000], streamingTotal: 20_000_000, marketing: 30_000_000, budget: 80_000_000, criticScore: 70, audienceScore: 70 });
  scheduleTalentPay(state, project);
  state.date = addWeeks(state.date, 60);
  settlePayouts(state);
  return project;
}

const backendCash = (state: GameState) => state.ledger.filter((row) => row.bucket === "backend").reduce((sum, row) => sum + row.amount, 0);
const paidGross = (state: GameState) => (state.payouts ?? []).filter((row) => row.kind === "backend" && row.paid).reduce((sum, row) => sum + row.amount, 0);

describe("negotiating backend", () => {
  it("asking for more fee does not kill a deal that already carries big points", () => {
    const { state } = deal({ points: 8, style: "first_dollar" });
    const result = counterOffer(state, "off_test", { fee: 1_100_000 }, true);
    expect(result.state.offers.find((row) => row.id === "off_test")!.status).toBe("accepted");
  });

  it("can win one extra point on top of the studio's offer", () => {
    const { state } = deal({ points: 8, style: "first_dollar" });
    const result = counterOffer(state, "off_test", { backend: 9 }, true);
    expect(result.state.offers.find((row) => row.id === "off_test")!.status).toBe("accepted");
  });

  it("points won on a deal with none are real and get paid", () => {
    const { state, project } = deal({ points: 0, style: "none" });
    const result = counterOffer(state, "off_test", { backend: 1 }, true);
    expect(result.ok).toBe(true);
    release(result.state, project.id);
    expect(backendCash(result.state)).toBeGreaterThan(0);
  });

  it("says no to points on a small role without losing the job", () => {
    const { state } = deal({ points: 0, style: "none", role: "Supporting" });
    const result = counterOffer(state, "off_test", { backend: 1 }, true);
    expect(result.ok).toBe(false);
    expect(result.state.offers.find((row) => row.id === "off_test")!.status).toBe("pending");
  });
});

describe("collecting backend", () => {
  for (const style of ["first_dollar", "box_office", "net"] as const) {
    it(`pays ${style} commission at the agreed rate`, () => {
      const { state, project } = deal({ points: 5, style });
      const signed = acceptOffer(state, "off_test", true).state;
      release(signed, project.id);
      expect(paidGross(signed)).toBeGreaterThan(0);
      expect(Math.abs(backendCash(signed) - paidGross(signed) * 0.05)).toBeLessThan(5);
    });
  }

  it("keeps the agreed rate after the client leaves", () => {
    const { state, project } = deal({ points: 5, style: "box_office" });
    const left = releaseClient(acceptOffer(state, "off_test", true).state, PERSON).state;
    release(left, project.id);
    expect(Math.abs(backendCash(left) - paidGross(left) * 0.05)).toBeLessThan(5);
  });

  it("pays nothing to someone dropped from the film", () => {
    const { state, project } = deal({ points: 5, style: "box_office" });
    const signed = acceptOffer(state, "off_test", true).state;
    const member = signed.projects.find((row) => row.id === project.id)!.cast.find((row) => row.personId === PERSON)!;
    member.writtenOut = true;
    member.active = false;
    release(signed, project.id);
    expect(backendCash(signed)).toBe(0);
  });
});

describe("backend through the real week loop", () => {
  it("lands in the bank after the film is shot and released", () => {
    const { state, project } = deal({ points: 8, style: "first_dollar" });
    const signed = acceptOffer(state, "off_test", true).state;
    const film = signed.projects.find((row) => row.id === project.id)!;
    const weeks = absWeek(film.release) - absWeek(signed.date) + 20;
    const catalog = fixtureCatalog();
    let now = signed;
    for (let i = 0; i < weeks; i++) now = advanceWeeks(now, catalog, 1, { stopOnEvent: false, autoResolveEvents: true }).state;
    const mine = now.ledger.filter((row) => row.bucket === "backend" && row.label.includes(film.title));
    expect(mine.length).toBeGreaterThan(1);
    expect(mine.reduce((sum, row) => sum + row.amount, 0)).toBeGreaterThan(0);
  }, 120_000);
});

describe("older saves and failed counters", () => {
  it("starts paying points that were stuck as no backend", () => {
    const { state, project } = deal({ points: 0, style: "none" });
    const signed = acceptOffer(state, "off_test", true).state;
    release(signed, project.id);
    signed.projects.find((row) => row.id === project.id)!.cast.find((row) => row.personId === PERSON)!.backend = 2;
    signed.backendModel = 2;
    migrateBackend(signed);
    signed.date = addWeeks(signed.date, 1);
    settlePayouts(signed);
    expect(backendCash(signed)).toBeGreaterThan(0);
    const once = backendCash(signed);
    migrateBackend(signed);
    settlePayouts(signed);
    expect(backendCash(signed)).toBe(once);
  });

  it("changes nothing when a counter cannot go through", () => {
    const { state } = deal({ points: 5, style: "box_office" });
    state.offers[0]!.dateFlexible = false;
    const result = counterOffer(state, "off_test", { fee: 1_200_000, dateShiftWeeks: 2 }, true);
    expect(result.ok).toBe(false);
    expect(result.state.offers[0]!.fee).toBe(1_000_000);
    expect(result.state.offers[0]!.status).toBe("pending");
  });
});
