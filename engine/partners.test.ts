import { describe, expect, it } from "vitest";
import { signClient } from "./actions";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { approveProposal, declineProposal } from "./partners";
import { contractEnd, absWeek } from "./schedule";
import { advanceWeeks } from "./turn";
import { assignAgent, hireAgent, setAgent } from "./v7";
import type { GameState } from "./types";

const catalog = fixtureCatalog();

function office(seed: number, tier: "Partner" | "Agent", years = 1): GameState {
  const state = createGame({ agencyName: "Xx", era: "today", seed, catalog });
  state.agency.cash = 20_000_000;
  expect(hireAgent(state).ok).toBe(true);
  const agent = state.agents![0]!;
  setAgent(state, agent.id, { tier, autonomy: "important" });
  let next = state;
  for (const actor of catalog.actors) {
    if (next.clients.filter((row) => row.agency === "player").length >= 2) break;
    const signed = signClient(next, catalog, actor.id, { commission: 10, years, exclusive: true, exitClause: true });
    if (signed.ok) next = signed.state;
  }
  for (const client of next.clients.filter((row) => row.agency === "player")) assignAgent(next, client.personId, agent.id);
  return next;
}

function run(state: GameState, weeks: number) {
  let s = state;
  for (let week = 0; week < weeks; week++) s = advanceWeeks(s, catalog, 1, { autoResolveEvents: true }).state;
  return s;
}

describe("partner agents", () => {
  it("line up a five year renewal before a contract ends, and nothing changes until approved", () => {
    const state = office(11, "Partner");
    const client = state.clients.find((row) => row.agency === "player")!;
    const before = contractEnd(client)!;
    const later = run(state, 30);
    const proposals = (later.partnerProposals ?? []).filter((row) => row.kind === "renew");
    expect(proposals.length).toBeGreaterThan(0);
    const mine = later.clients.find((row) => row.personId === proposals[0]!.personId)!;
    expect(contractEnd(mine)!).toEqual(contractEnd(client) ?? before);
    expect(proposals[0]!.years).toBe(5);
    expect(later.inbox.some((item) => item.kind === "proposal" && item.decision)).toBe(true);

    const approved = approveProposal(later, catalog, proposals[0]!.id);
    expect(approved.ok).toBe(true);
    const renewed = approved.state.clients.find((row) => row.personId === proposals[0]!.personId)!;
    expect(renewed.contract!.termYears).toBe(5);
    expect(approved.state.partnerProposals!.some((row) => row.id === proposals[0]!.id)).toBe(false);
  }, 120_000);

  it("can be told no, and will not ask again straight away", () => {
    const state = run(office(12, "Partner"), 30);
    const proposal = state.partnerProposals!.find((row) => row.kind === "renew")!;
    const passed = declineProposal(state, proposal.id);
    expect(passed.ok).toBe(true);
    expect(passed.state.partnerProposals!.some((row) => row.id === proposal.id)).toBe(false);
    const again = run(passed.state, 3);
    expect(again.partnerProposals!.some((row) => row.kind === "renew" && row.personId === proposal.personId)).toBe(false);
  }, 120_000);

  it("only partners do it", () => {
    const state = run(office(11, "Agent"), 30);
    expect(state.partnerProposals ?? []).toHaveLength(0);
    expect((state.scouts ?? []).some((trip) => trip.by)).toBe(false);
  }, 120_000);

  it("send scouts and bring a find to you to approve", () => {
    let proposals = 0;
    let trips = 0;
    for (const seed of [21, 22, 23]) {
      let state = office(seed, "Partner", 5);
      for (let week = 0; week < 120; week++) {
        state = advanceWeeks(state, catalog, 1, { autoResolveEvents: true }).state;
        if ((state.scouts ?? []).some((trip) => trip.by)) trips++;
        const sign = (state.partnerProposals ?? []).find((row) => row.kind === "sign");
        if (sign) {
          proposals++;
          const before = state.clients.filter((row) => row.agency === "player").length;
          expect(state.clients.some((row) => row.personId === sign.personId && row.agency === "player")).toBe(false);
          const approved = approveProposal(state, catalog, sign.id);
          if (approved.ok) {
            const client = approved.state.clients.find((row) => row.personId === sign.personId)!;
            expect(client.agency).toBe("player");
            expect(client.contract!.termYears).toBe(5);
            expect(approved.state.clients.filter((row) => row.agency === "player").length).toBe(before + 1);
          }
          break;
        }
      }
    }
    expect(trips).toBeGreaterThan(0);
    expect(proposals).toBeGreaterThan(0);
    void absWeek;
  }, 300_000);
});
