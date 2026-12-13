/** Time off a client asks for. It starts after their last booked job and no new work comes in until it ends. */
import { clamp } from "./people";
import { absWeek, addWeeks, formatDate, fromAbs, personBlocks } from "./schedule";
import type { ActionResult, Client, GameState, Hold } from "./types";

export const BREAK_WEEKS = [4, 8, 12, 26, 52] as const;

export function breakHold(state: GameState, personId: number): Hold | undefined {
  return state.holds.find((hold) => hold.personId === personId && hold.kind === "break");
}

/** True from the day a break is agreed until it ends, so nothing new is offered in the wait or the break itself. */
export function onBreak(state: GameState, personId: number): boolean {
  const hold = breakHold(state, personId);
  return Boolean(hold && absWeek(hold.end) >= absWeek(state.date));
}

/** The first week after everything already booked. */
export function breakStart(state: GameState, personId: number): GameDate {
  let last = absWeek(state.date) - 1;
  for (const block of personBlocks(state, personId)) last = Math.max(last, block.end);
  return fromAbs(last + 1);
}

type GameDate = GameState["date"];

function refuse(state: GameState, message: string): ActionResult {
  return { state, ok: false, message };
}

function tell(state: GameState, title: string, body: string, href: string): void {
  state.inbox.unshift({ id: `in_${++state.seq}`, date: { ...state.date }, kind: "system", title, body, href, read: false, resolved: false });
}

function mine(state: GameState, personId: number): Client | undefined {
  return state.clients.find((row) => row.personId === personId && row.agency === "player" && row.contract && !row.retired);
}

export function startBreak(input: GameState, personId: number, weeks: number): ActionResult {
  const state = structuredClone(input);
  const client = mine(state, personId);
  if (!client) return refuse(input, "Pick one of your clients.");
  if (!BREAK_WEEKS.includes(weeks as (typeof BREAK_WEEKS)[number])) return refuse(input, "Pick how long the break lasts.");
  if (onBreak(state, personId)) return refuse(input, `${client.name} already has a break planned.`);
  const waiting = state.offers.filter((offer) => offer.personId === personId && offer.status === "pending").length;
  if (waiting > 0) return refuse(input, `Answer the ${waiting === 1 ? "offer" : `${waiting} offers`} waiting for ${client.name} first. Anything on their calendar is booked before the break starts.`);
  if (state.events.some((event) => event.type === "directing_job" && event.personId === personId && !event.resolved)) return refuse(input, `Answer the directing job waiting for ${client.name} first.`);
  const start = breakStart(state, personId);
  const end = addWeeks(start, weeks);
  state.holds = state.holds.filter((hold) => !(hold.personId === personId && hold.kind === "break"));
  state.holds.push({ id: `hold_${++state.seq}`, personId, start, end, reason: "Break", kind: "break" });
  client.loyalty = clamp(client.loyalty + 4, 1, 99);
  const now = absWeek(start) <= absWeek(state.date);
  return { state, ok: true, message: `${client.name} takes ${weeks} weeks off${now ? " from now" : ` from ${formatDate(start)}, after their last booked job`}. No new offers until ${formatDate(end)}.`, href: `/actors/${personId}` };
}

export function endBreak(input: GameState, personId: number): ActionResult {
  const state = structuredClone(input);
  const client = mine(state, personId);
  const hold = breakHold(state, personId);
  if (!client || !hold) return refuse(input, "They are not on a break.");
  state.holds = state.holds.filter((row) => row.id !== hold.id);
  return { state, ok: true, message: `${client.name}'s break is over. Offers can come in again.`, href: `/actors/${personId}` };
}

/** Weekly: tell you when a break starts and when it ends. */
export function tickBreaks(state: GameState): void {
  const now = absWeek(state.date);
  for (const hold of state.holds.filter((row) => row.kind === "break")) {
    const client = state.clients.find((row) => row.personId === hold.personId);
    if (!client || client.agency !== "player" || !client.contract) {
      state.holds = state.holds.filter((row) => row.id !== hold.id);
      continue;
    }
    if (absWeek(hold.end) < now) {
      state.holds = state.holds.filter((row) => row.id !== hold.id);
      tell(state, `${client.name} is back from their break`, "Rested and ready. Offers can come in again.", `/actors/${client.personId}`);
      continue;
    }
    if (!hold.began && absWeek(hold.start) <= now) {
      hold.began = true;
      client.strain = 0;
      client.mood = "Content";
      tell(state, `${client.name} starts their break`, `Back ${formatDate(hold.end)}. No new offers until then.`, `/actors/${client.personId}`);
    }
  }
}
