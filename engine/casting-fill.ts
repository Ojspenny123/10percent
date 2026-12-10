import { livingCatalog } from "./careers";
import { BUDGETS } from "./constants";
import { quotePackage } from "./money";
import { ageOn, clamp, clientFromCatalog } from "./people";
import { actorBusy, clashAt, productionWindow } from "./production-dates";
import { attachCast } from "./productions";
import { absWeek } from "./schedule";
import type { ActionResult, Catalog, Client, GameState, Production, RoleType } from "./types";

/** Takes someone off a picture that has not been financed, and undoes what the fee did to loyalty. */
export function removeCast(input: GameState, productionId: string, personId: number): ActionResult {
  const state = structuredClone(input);
  const production = state.productions?.find((row) => row.id === productionId);
  const member = production?.cast.find((row) => row.personId === personId);
  if (!production || !member || production.stage !== "packaging") return { ok: false, state, message: "Cast can only be changed before the film is financed." };
  const client = state.clients.find((row) => row.personId === personId && row.agency === "player");
  if (client && member.loyaltyDelta) client.loyalty = clamp(client.loyalty - member.loyaltyDelta, 1, 99);
  production.cast = production.cast.filter((row) => row.personId !== personId);
  return { ok: true, state, message: `${member.name} is off the picture.`, href: `/productions/${productionId}` };
}

/** The parts still open once the lead is in. */
export function openRoles(production: Production): RoleType[] {
  const count = (role: RoleType) => production.cast.filter((member) => member.role === role).length;
  const supporting = production.tier === "micro-indie" ? 2 : 3;
  return [
    ...(count("Co-lead") ? [] : (["Co-lead"] as RoleType[])),
    ...Array.from({ length: Math.max(0, supporting - count("Supporting")) }, (): RoleType => "Supporting"),
  ];
}

/**
 * Fills the other parts around the lead with people who are free for the dates, at their market
 * fee, keeping the cast inside what the budget level can carry. Your own clients go first.
 */
export function fillCast(input: GameState, catalog: Catalog, productionId: string): ActionResult {
  const first = input.productions?.find((row) => row.id === productionId);
  if (!first || first.stage !== "packaging") return { ok: false, state: input, message: "Cast is filled during packaging." };
  if (!first.cast.some((member) => member.role === "Lead" || member.role === "Co-lead")) return { ok: false, state: input, message: "Pick your lead first." };
  const roles = openRoles(first);
  if (!roles.length) return { ok: false, state: input, message: "Every part is already filled." };

  const window = productionWindow(input, first);
  const start = absWeek(window.shootStart);
  const spec = BUDGETS[first.tier];
  const middle = (spec.min + spec.max) / 2;
  const small = first.tier === "micro-indie" || first.tier === "indie";
  const ceiling = Math.min(middle * 0.6, small ? spec.max * 0.7 : Infinity);

  const mine = input.clients.filter((client) => client.agency === "player" && client.contract);
  const known = new Map(input.clients.map((client) => [client.personId, client]));
  const outsiders = livingCatalog(input, catalog)
    .actors.filter((actor) => known.get(actor.id)?.agency !== "player")
    .map((actor) => known.get(actor.id) ?? clientFromCatalog(actor, "unsigned", input.date, null));
  const pool: Client[] = [...mine, ...outsiders].filter((client) => (ageOn(client.birthday, input.date) ?? 30) >= 18);
  const free = new Map<number, boolean>();
  const isFree = (client: Client) => {
    let value = free.get(client.personId);
    if (value === undefined) {
      value = !clashAt(actorBusy(input, client.personId, first), start, window.weeks);
      free.set(client.personId, value);
    }
    return value;
  };

  let state = input;
  const added: string[] = [];
  for (const [index, role] of roles.entries()) {
    const production = state.productions!.find((row) => row.id === productionId)!;
    const used = production.cast.reduce((sum, member) => sum + member.fee, 0) + production.directorFee;
    const weight = (name: RoleType) => (name === "Co-lead" ? 3 : 1);
    const room = Math.max(0, ceiling - used) * (weight(role) / roles.slice(index).reduce((sum, name) => sum + weight(name), 0));
    const taken = new Set(production.cast.map((member) => member.personId));
    const priced = pool
      .filter((client) => !taken.has(client.personId))
      .map((client) => ({ client, fee: quotePackage({ fame: client.fame, role, tier: production.tier, filmStar: client.filmStar, genre: production.genre }).fee }));
    const draw = (row: { client: Client }) => row.client.filmStar + row.client.stats.buzz * 0.5 + (row.client.agency === "player" ? 40 : 0);
    const within = priced.filter((row) => row.fee <= room).sort((a, b) => draw(b) - draw(a));
    // Nobody fits the money: take the cheapest who can do it.
    const queue = within.length ? within : [...priced].sort((a, b) => a.fee - b.fee);
    for (const row of queue) {
      if (!isFree(row.client)) continue;
      const result = attachCast(state, catalog, productionId, row.client.personId, role, row.fee);
      if (!result.ok) continue;
      state = result.state;
      added.push(`${row.client.name} (${role.toLowerCase()})`);
      break;
    }
  }
  if (!added.length) return { ok: false, state: input, message: "Nobody free fits this budget for those dates. Move the shoot or raise the tier." };
  const short = roles.length - added.length;
  return { ok: true, state, message: `Cast filled: ${added.join(", ")}.${short ? ` ${short} part${short === 1 ? " is" : "s are"} still open.` : ""}`, href: `/productions/${productionId}` };
}
