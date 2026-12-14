import { clamp } from "./people";
import { absWeek } from "./schedule";
import type { Client, GameState, Offer } from "./types";

/** What a client cares about most. Made up for the game: it says nothing about any real person. */
export type Priority = "income" | "prestige" | "balance";

export const PRIORITY_LABEL: Record<Priority, string> = { income: "money", prestige: "serious, respected work", balance: "a manageable schedule" };

/** Fixed for a person, so the same client always cares about the same thing. */
export function clientPriority(client: Pick<Client, "personId">): Priority {
  const mixed = (Math.imul(client.personId + 7919, 2654435761) >>> 0) % 3;
  return (["income", "prestige", "balance"] as const)[mixed]!;
}

function booked(state: GameState, client: Client): number {
  const now = absWeek(state.date);
  return state.projects.filter((p) => !p.ended && !p.cancelled && p.cast.some((m) => m.personId === client.personId && m.active && !m.writtenOut) && absWeek(p.release) <= now + 52).length;
}

/** The loyalty change from how an offer was answered, with the reason in words. Null when it makes no difference. */
export function priorityEffect(state: GameState, client: Client, offer: Offer, answer: "accept" | "decline"): { delta: number; cause: string } | null {
  const priority = clientPriority(client);
  const rich = offer.walkAwayFee > 0 && offer.fee >= offer.walkAwayFee * 1.15;
  const poor = offer.walkAwayFee > 0 && offer.fee < offer.walkAwayFee * 1.02;
  let delta = 0;
  let why = "";
  if (priority === "income") {
    if (answer === "accept" && rich) [delta, why] = [2, "the fee was well above what they would take"];
    else if (answer === "accept" && poor) [delta, why] = [-2, "the fee was barely what they would take"];
    else if (answer === "decline" && rich) [delta, why] = [-2, "you turned down a rich offer"];
  } else if (priority === "prestige") {
    if (answer === "accept" && offer.prestige >= 60) [delta, why] = [2, "it was serious, respected work"];
    else if (answer === "accept" && offer.prestige < 35) [delta, why] = [-2, "it was not the kind of work they want to be known for"];
    else if (answer === "decline" && offer.prestige >= 60) [delta, why] = [-2, "you turned down serious work"];
  } else {
    const load = booked(state, client);
    if (answer === "accept" && load >= 3) [delta, why] = [-2, "their calendar was already full"];
    else if (answer === "accept" && load <= 1) [delta, why] = [1, "they had room in their year"];
    else if (answer === "decline" && load >= 3) [delta, why] = [1, "you protected a full calendar"];
  }
  if (!delta) return null;
  return { delta, cause: `${client.name} cares most about ${PRIORITY_LABEL[priority]}, and ${why}. Loyalty ${delta > 0 ? "+" : ""}${delta}.` };
}

/** Applies the change to the client and returns the cause line for the decision log, or null. */
export function applyPriority(state: GameState, client: Client, offer: Offer, answer: "accept" | "decline"): string | null {
  const effect = priorityEffect(state, client, offer, answer);
  if (!effect) return null;
  client.loyalty = clamp(client.loyalty + effect.delta, 1, 99);
  return effect.cause;
}
