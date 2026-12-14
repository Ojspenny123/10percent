/** How a client splits their career between acting and directing. */
import { clamp } from "./people";
import type { ActionResult, Client, GameState } from "./types";

/** Share of the career spent directing, 0 (all acting) to 100 (all directing). */
export function directingShare(client: Client): number {
  if (client.focus != null) return client.focus;
  return client.primaryFocus === "Director" ? 90 : client.primaryFocus === "Both" ? 50 : 0;
}

/** The label that the rest of the engine reads. */
export function focusLabel(share: number): "Actor" | "Both" | "Director" {
  return share >= 70 ? "Director" : share >= 25 ? "Both" : "Actor";
}

export function setFocus(input: GameState, personId: number, value: number): ActionResult {
  const state = structuredClone(input);
  const client = state.clients.find((row) => row.personId === personId && row.agency === "player");
  if (!client) return { state: input, ok: false, message: "They are not on your roster." };
  const share = clamp(Math.round(value / 5) * 5, 0, 100);
  client.focus = share;
  client.primaryFocus = focusLabel(share);
  const line = share === 0 ? "All acting." : share === 100 ? "All directing." : `${100 - share}% acting, ${share}% directing.`;
  return { state, ok: true, message: `${client.name}: ${line}`, href: `/actors/${personId}` };
}
