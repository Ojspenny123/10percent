import { describe, expect, it } from "vitest";
import { signClient } from "./actions";
import { fillCast, removeCast } from "./casting-fill";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { upfrontFee } from "./money";
import { attachCast, attachDirector, chooseConcept, chooseDistribution, developProduction, financeProduction, migrateProductions, scheduleTalentPay } from "./productions";
import type { GameState } from "./types";

const catalog = fixtureCatalog();

function packaged(seed = 12): { state: GameState; id: string; lead: number } {
  let state = createGame({ agencyName: "Paper Lantern", era: "today", seed, catalog });
  state.agency.cash = 8_000_000;
  state = developProduction(state, "Horror", "micro-indie", 6, 4).state;
  const id = state.productions![0]!.id;
  state = chooseConcept(state, id, 0).state;
  state = attachDirector(state, catalog, id, catalog.directors[1]!.id).state;
  const lead = catalog.actors.find((actor) => !state.clients.some((client) => client.personId === actor.id))!.id;
  state = signClient(state, catalog, lead, { commission: 10, years: 4, exclusive: true, exitClause: true }).state;
  const client = state.clients.find((row) => row.personId === lead)!;
  const fee = upfrontFee({ fame: client.fame, role: "Lead", tier: "micro-indie", filmStar: client.filmStar, genre: "Horror" });
  state = attachCast(state, catalog, id, lead, "Lead", fee).state;
  return { state, id, lead };
}

describe("making your own film", () => {
  it("fills the other parts once there is a lead, without doubling anyone up", () => {
    const { state, id } = packaged();
    const result = fillCast(state, catalog, id);
    expect(result.ok).toBe(true);
    const cast = result.state.productions![0]!.cast;
    expect(cast.map((member) => member.role)).toEqual(["Lead", "Co-lead", "Supporting", "Supporting"]);
    expect(new Set(cast.map((member) => member.personId)).size).toBe(cast.length);
  });

  it("will not fill a cast before there is a lead", () => {
    const { state, id, lead } = packaged();
    const empty = removeCast(state, id, lead).state;
    expect(empty.productions![0]!.cast).toEqual([]);
    expect(fillCast(empty, catalog, id).ok).toBe(false);
  });

  it("gives the budget back out of the takings, once", () => {
    const { state, id } = packaged();
    const financed = chooseDistribution(financeProduction(state, id, "cash").state, id, "theatrical").state;
    const production = financed.productions![0]!;
    const project = financed.projects.find((row) => row.id === production.projectId)!;
    // Takes exactly what it cost, in rentals terms, with money to spare.
    project.domesticTotal = project.budget * 6;
    project.internationalTotal = 0;
    project.totalGross = project.domesticTotal;
    scheduleTalentPay(financed, project);
    const settlement = financed.productions![0]!.settlement!;
    const coming = financed.payouts!.filter((row) => row.kind === "profit").reduce((sum, row) => sum + row.amount, 0);
    expect(settlement.net).toBeGreaterThan(0);
    expect(coming).toBe(settlement.back);
    expect(settlement.back).toBe(settlement.spent + settlement.net);
  });

  it("pays an older save what the double charge took", () => {
    const { state, id } = packaged();
    const financed = chooseDistribution(financeProduction(state, id, "cash").state, id, "theatrical").state;
    const project = financed.projects.find((row) => row.id === financed.productions![0]!.projectId)!;
    project.domesticTotal = project.budget * 6;
    project.internationalTotal = 0;
    project.totalGross = project.domesticTotal;
    scheduleTalentPay(financed, project);
    const right = financed.productions![0]!.settlement!;
    // As the old rules left it: only the surplus was paid, and it has all arrived.
    for (const row of financed.payouts!.filter((item) => item.kind === "profit")) row.paid = true;
    const profits = financed.payouts!.filter((item) => item.kind === "profit");
    profits.forEach((row, index) => (row.amount = index === 0 ? right.net : 0));
    delete financed.productionModel;
    migrateProductions(financed);
    const owed = financed.payouts!.filter((row) => row.kind === "profit" && !row.paid).reduce((sum, row) => sum + row.amount, 0);
    expect(owed).toBe(right.spent);
    migrateProductions(financed);
    expect(financed.payouts!.filter((row) => row.kind === "profit" && !row.paid)).toHaveLength(1);
  });
});
