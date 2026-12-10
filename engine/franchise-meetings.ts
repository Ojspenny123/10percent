import { clamp } from "./people";
import { addWeeks, formatDate } from "./schedule";
import type { Client, GameState } from "./types";

/** Weeks between the meeting and the studio's answer. */
export const FRANCHISE_ANSWER_WEEKS = 3;

export type FranchiseRead = {
  /** Chance the studio comes back with an offer, 0 to 1. */
  odds: number;
  /** How the studio sees them, out of 100. */
  draw: number;
  /** In plain words, for before the meeting. */
  outlook: string;
  /** What counts against them. */
  doubts: string[];
};

export function tiedToFranchise(client: Client): string | null {
  return client.franchises.find((lock) => lock.films.some((film) => film.status === "held"))?.title ?? null;
}

export function franchiseRead(client: Client): FranchiseRead {
  const draw = Math.round(client.filmStar * 0.5 + client.stats.starPower * 0.3 + client.stats.buzz * 0.2);
  const doubts: string[] = [];
  if (client.filmStar < 55) doubts.push(`their box-office draw is thin (film star ${client.filmStar}, studios like 55 or more)`);
  if (client.stats.starPower < 50) doubts.push(`audiences do not know them well enough yet (star power ${client.stats.starPower})`);
  if (client.stats.buzz < 40) doubts.push(`nobody is talking about them right now (buzz ${client.stats.buzz})`);
  if (client.stats.reputation < 35) doubts.push(`the studio is wary of their reputation (${client.stats.reputation})`);
  const odds = clamp(Math.round(20 + (draw - 45) * 1.8 - (client.stats.reputation < 35 ? 25 : 0)), 5, 85) / 100;
  const outlook = odds >= 0.6 ? "The studio is keen. This could well happen." : odds >= 0.3 ? "It could go either way." : "It is a long shot.";
  return { odds, draw, outlook, doubts };
}

/** Why they were passed over, and what would change it. */
export function passReason(read: FranchiseRead): string {
  if (!read.doubts.length) return "Nothing against them: the studio simply went with another name. They are worth putting up again.";
  return `The studio passed because ${read.doubts.slice(0, 2).join(", and ")}. A hit or some good press would change the picture.`;
}

export function awaitingFranchise(state: GameState, personId: number): boolean {
  return Boolean(state.franchiseMeetings?.some((meeting) => meeting.personId === personId));
}

/** Books the meeting and says when to expect the answer. */
export function bookFranchiseMeeting(state: GameState, client: Client): string {
  const due = addWeeks(state.date, FRANCHISE_ANSWER_WEEKS);
  state.franchiseMeetings = [...(state.franchiseMeetings ?? []).filter((meeting) => meeting.personId !== client.personId), { personId: client.personId, due }];
  return `${client.name} is taking the meeting. The studio answers around ${formatDate(due)}. ${franchiseRead(client).outlook}`;
}
