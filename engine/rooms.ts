/** What each office room does week to week, and a tally of what it has done for you. */
import { pushApproach } from "./actions";
import { clamp } from "./people";
import { reputationNeeded } from "./marquee";
import { absWeek } from "./schedule";
import { hasUpgrade } from "./v7";
import type { Catalog, Client, GameState } from "./types";

/** The sentence shown on the Office page, given the running tally. */
export const ROOM_TALLY: Record<string, (n: number) => string> = {
  meeting_rooms: (n) => `${n} counter-offers saved by the extra room to push`,
  boardroom: (n) => `${n} points of agency reputation`,
  screening: (n) => `$${n.toLocaleString("en-US")} of extra weight behind awards campaigns`,
  casting: (n) => `${n} extra offers brought in`,
  edit_bay: (n) => `$${n.toLocaleString("en-US")} saved on your own productions`,
  press_room: (n) => `${n} points of client buzz`,
  lounge: (n) => `${n} points of client loyalty`,
  terrace: (n) => `${n} points of client buzz`,
  games: (n) => `${n} points of client loyalty`,
  chef: (n) => `${n} points of client loyalty`,
  club: (n) => `${n} actors asked for a meeting`,
  spa: (n) => `${n} points of loyalty won back from unhappy clients`,
  gym: (n) => `${n} points of marketability`,
  rehearsal: (n) => `${n} points of talent and range`,
  green_room: (n) => `${n} talk-show appearances helped`,
  canteen: (n) => `${n} points of agent loyalty`,
  training_room: (n) => `${n} points of agent judgement`,
  workspace: (n) => `${n} weeks of steadier agents`,
  art: (n) => `${n} points of agency reputation`,
  reception: (n) => `${n} points of agency reputation`,
  awards_cabinet: (n) => `$${n.toLocaleString("en-US")} of extra weight behind awards campaigns`,
  privacy: (n) => `${n} messy stories kept out of the papers`,
  analytics: (n) => `${n} open offers priced for you`,
  podcast: (n) => `${n} points of social reach`,
  desks: () => "Four extra desks for staff",
};

export function logRoom(state: GameState, id: string, amount: number): void {
  if (amount <= 0) return;
  const log = (state.roomLog ??= {});
  const row = (log[id] ??= { since: { ...state.date }, n: 0 });
  row.n += Math.round(amount);
}

/** Awards money goes further with a screening room and a cabinet of trophies. */
export function campaignWeight(state: GameState, amount: number): number {
  let extra = 0;
  for (const [id, rate] of [["screening", 0.25], ["awards_cabinet", 0.08]] as const) {
    if (!hasUpgrade(state, id)) continue;
    logRoom(state, id, amount * rate);
    extra += amount * rate;
  }
  return Math.round(amount + extra);
}

export function tickRooms(state: GameState, catalog: Catalog): void {
  const now = absWeek(state.date);
  const mine = state.clients.filter((client) => client.agency === "player" && client.contract);
  const every = (weeks: number) => now % weeks === 0;
  const lift = (id: string, weeks: number, key: "buzz" | "marketability" | "loyalty", by: number, who: Client[] = mine) => {
    if (!hasUpgrade(state, id) || !every(weeks)) return;
    let added = 0;
    for (const client of who) {
      const holder = key === "loyalty" ? client : client.stats;
      const record = holder as unknown as Record<string, number>;
      const next = clamp(record[key]! + by, 1, 99);
      added += next - record[key]!;
      record[key] = next;
    }
    logRoom(state, id, added);
  };
  lift("lounge", 4, "loyalty", 1);
  lift("games", 8, "loyalty", 1);
  lift("chef", 8, "loyalty", 1);
  lift("spa", 4, "loyalty", 2, mine.filter((client) => client.mood === "Unhappy" || client.mood === "Furious" || client.mood === "Uneasy"));
  lift("press_room", 4, "buzz", 1);
  lift("terrace", 8, "buzz", 1);
  lift("gym", 12, "marketability", 1);
  for (const id of ["art", "reception", "boardroom"]) {
    if (!hasUpgrade(state, id) || !every(26) || state.agency.reputation >= 99) continue;
    state.agency.reputation += 1;
    logRoom(state, id, 1);
  }
  if (hasUpgrade(state, "canteen") && every(4)) {
    for (const agent of state.agents ?? []) {
      if (agent.loyalty >= 99) continue;
      agent.loyalty += 1;
      logRoom(state, "canteen", 1);
    }
  }
  if (hasUpgrade(state, "club") && every(26)) {
    const taken = new Set([...state.clients.map((client) => client.personId), ...state.approaches.map((row) => row.personId)]);
    const open = catalog.actors.filter((person) => !taken.has(person.id) && reputationNeeded(person.standing) <= state.agency.reputation);
    const person = open[(Math.imul(now, 2654435761) >>> 0) % Math.max(1, open.length)];
    if (person && pushApproach(state, catalog, person.id)) logRoom(state, "club", 1);
  }
}
