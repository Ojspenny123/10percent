/** Partner agents send scouts out, bring the best find to you, and tee up renewals. Nothing is signed without approval. */
import { book, maxCommission, renewContract, signClient } from "./actions";
import { SCOUT_PLACES } from "./newcomers";
import { clientFromCatalog, rosterCap, seedStats } from "./people";
import { chance, makeRng, pick } from "./rng";
import { absWeek, addWeeks, contractEnd } from "./schedule";
import { assignAgent } from "./v7";
import type { ActionResult, Catalog, FirmAgent, GameState, PartnerProposal } from "./types";

export const PARTNER_YEARS = 5;
/** Weeks before a contract ends that a partner starts the renewal. */
export const RENEWAL_LEAD = 26;
/** A signing proposal lapses if you leave it this long. */
const SIGN_LIFE = 8;
/** Cash left in the bank before a partner spends on a trip. */
const BUFFER = 250_000;

const partners = (state: GameState): FirmAgent[] => (state.agents ?? []).filter((agent) => agent.tier === "Partner" && agent.scouting !== false);
const player = (state: GameState) => state.clients.filter((client) => client.agency === "player" && client.contract);

function dice(state: GameState, salt: number) {
  return makeRng(((Math.imul(state.seed || 1, 37) + absWeek(state.date) * 1013 + salt) >>> 0) || 1);
}

function tell(state: GameState, proposal: PartnerProposal, title: string, body: string): void {
  state.inbox.unshift({ id: `in_${++state.seq}`, date: { ...state.date }, kind: "proposal", title, body, href: `/agents#proposal-${proposal.id}`, read: false, resolved: false, refId: proposal.id, decision: true });
}

export function proposalLine(proposal: PartnerProposal): string {
  return proposal.kind === "sign"
    ? `${proposal.agentName} wants to sign ${proposal.name} for ${PARTNER_YEARS} years at ${proposal.commission}%.`
    : `${proposal.agentName} wants to renew ${proposal.name} for ${PARTNER_YEARS} years at ${proposal.commission}%.`;
}

/** Runs once a week from the life tick, after scouts report back. */
export function tickPartners(state: GameState): void {
  state.partnerProposals ??= [];
  state.partnerDeclined ??= {};
  const now = absWeek(state.date);
  const team = partners(state);
  // Old proposals go quietly.
  state.partnerProposals = state.partnerProposals.filter((proposal) => {
    if (!state.agents?.some((agent) => agent.id === proposal.agentId)) return false;
    if (proposal.kind === "sign") return now - absWeek(proposal.date) <= SIGN_LIFE;
    const client = state.clients.find((row) => row.personId === proposal.personId && row.agency === "player");
    const end = client ? contractEnd(client) : null;
    return Boolean(end && absWeek(end) >= now);
  });
  for (const agent of team) {
    reportFinds(state, agent);
    renewals(state, agent);
    sendScout(state, agent);
  }
}

function pending(state: GameState, kind: PartnerProposal["kind"], key: { agentId?: string; personId?: number }): boolean {
  return (state.partnerProposals ?? []).some((row) => row.kind === kind && (key.agentId == null || row.agentId === key.agentId) && (key.personId == null || row.personId === key.personId));
}

function roomFor(state: GameState): boolean {
  const waiting = (state.partnerProposals ?? []).filter((row) => row.kind === "sign").length;
  return player(state).length + waiting < rosterCap(state.agency.tier);
}

function sendScout(state: GameState, agent: FirmAgent): void {
  const away = state.scouts ?? [];
  if (away.length >= 2 || away.some((trip) => trip.by === agent.id) || pending(state, "sign", { agentId: agent.id }) || !roomFor(state)) return;
  const rng = dice(state, agent.id.length * 131 + agent.negotiation);
  // A trip every ten weeks or so.
  if (!chance(rng, 0.1)) return;
  const free = SCOUT_PLACES.filter((place) => !away.some((trip) => trip.place === place.id));
  const place = pick(rng, free);
  if (!place || state.agency.cash < place.cost + BUFFER) return;
  book(state, -place.cost, `Scouting trip · ${place.name} (${agent.name})`, "overhead");
  state.scouts = [...away, { place: place.id, due: addWeeks(state.date, 6), by: agent.id }];
}

function reportFinds(state: GameState, agent: FirmAgent): void {
  const now = absWeek(state.date);
  const fresh = (state.scoutFinds ?? []).filter((find) => find.by === agent.id && absWeek(find.date) === now);
  if (fresh.length === 0 || pending(state, "sign", { agentId: agent.id })) return;
  let best: { personId: number; score: number } | null = null;
  for (const find of fresh) {
    const person = (state.newcomers ?? []).find((row) => row.id === find.personId);
    if (!person || state.clients.some((row) => row.personId === person.id && row.agency === "player")) continue;
    if ((state.partnerDeclined ?? {})[person.id] > now) continue;
    const { stats } = seedStats(person);
    const score = stats.talent + stats.starPower + (person.genreMix[agent.genre] ? 6 : 0);
    if (!best || score > best.score) best = { personId: person.id, score };
  }
  if (!best || !roomFor(state)) return;
  const person = state.newcomers!.find((row) => row.id === best!.personId)!;
  const { stats } = seedStats(person);
  const commission = Math.min(10, maxCommission(clientFromCatalog(person, "unsigned", state.date, null), state.agency.reputation, false));
  if (commission < 5) return;
  const proposal: PartnerProposal = {
    id: `pp_${++state.seq}`,
    kind: "sign",
    agentId: agent.id,
    agentName: agent.name,
    personId: person.id,
    name: person.name,
    commission,
    years: PARTNER_YEARS,
    date: { ...state.date },
    note: `Talent ${stats.talent}, star power ${stats.starPower}. Found on the scouting trip.`,
  };
  state.partnerProposals!.push(proposal);
  tell(state, proposal, `${agent.name} found someone`, `${proposalLine(proposal)} ${proposal.note} Your call.`);
}

function renewals(state: GameState, agent: FirmAgent): void {
  const now = absWeek(state.date);
  for (const client of player(state)) {
    if (client.agentId !== agent.id) continue;
    const end = contractEnd(client);
    if (!end) continue;
    const left = absWeek(end) - now;
    if (left < 0 || left > RENEWAL_LEAD) continue;
    if (pending(state, "renew", { personId: client.personId })) continue;
    if ((state.partnerDeclined ?? {})[client.personId] > now) continue;
    const ceiling = maxCommission(client, state.agency.reputation, false) + (client.loyalty > 70 ? 2 : 0);
    const commission = Math.min(client.contract!.commission, ceiling);
    const proposal: PartnerProposal = {
      id: `pp_${++state.seq}`,
      kind: "renew",
      agentId: agent.id,
      agentName: agent.name,
      personId: client.personId,
      name: client.name,
      commission,
      years: PARTNER_YEARS,
      date: { ...state.date },
      note: `Their contract ends in ${left} week${left === 1 ? "" : "s"}.`,
    };
    state.partnerProposals!.push(proposal);
    tell(state, proposal, `${agent.name} has a renewal ready`, `${proposalLine(proposal)} ${proposal.note} Your call.`);
  }
}

function close(state: GameState, id: string): void {
  state.partnerProposals = (state.partnerProposals ?? []).filter((row) => row.id !== id);
  for (const item of state.inbox) if (item.refId === id) item.resolved = true;
}

export function approveProposal(input: GameState, catalog: Catalog, id: string): ActionResult {
  const proposal = input.partnerProposals?.find((row) => row.id === id);
  if (!proposal) return { state: input, ok: false, message: "That proposal is gone." };
  let result: ActionResult;
  if (proposal.kind === "sign") {
    result = { state: input, ok: false, message: "" };
    for (const commission of [proposal.commission, proposal.commission - 2, proposal.commission - 4].filter((value) => value >= 4)) {
      result = signClient(input, catalog, proposal.personId, { commission, years: PARTNER_YEARS, exclusive: true, exitClause: false });
      if (result.ok) break;
    }
    if (result.ok) assignAgent(result.state, proposal.personId, proposal.agentId);
  } else {
    const client = input.clients.find((row) => row.personId === proposal.personId && row.agency === "player");
    result = renewContract(input, proposal.personId, { commission: proposal.commission, years: PARTNER_YEARS, exclusive: client?.contract?.exclusive ?? true, exitClause: false });
  }
  if (!result.ok) return { ...result, state: input };
  close(result.state, id);
  return { ...result, message: `${result.message} (${proposal.agentName})`, href: "/agents" };
}

export function declineProposal(input: GameState, id: string): ActionResult {
  const proposal = input.partnerProposals?.find((row) => row.id === id);
  if (!proposal) return { state: input, ok: false, message: "That proposal is gone." };
  const state = structuredClone(input);
  state.partnerDeclined ??= {};
  state.partnerDeclined[proposal.personId] = absWeek(state.date) + (proposal.kind === "sign" ? 52 : RENEWAL_LEAD);
  close(state, id);
  return { state, ok: true, message: `Passed on ${proposal.name}.`, href: "/agents" };
}

/** Lets a partner bring someone to the agency's attention even without a scouting trip. */
export function partnerCount(state: GameState): number {
  return partners(state).length;
}

