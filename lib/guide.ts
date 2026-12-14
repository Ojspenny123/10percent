import type { GameState } from "@/engine/types";

export type GuideStep = { id: string; label: string; why: string; href: string; done: boolean };

/** The first-weeks guide is worked out from the save, so skipping, resuming and replaying it never grants or costs anything. */
export function guideSteps(state: GameState): GuideStep[] {
  const mine = state.clients.filter((client) => client.agency === "player" && client.contract);
  return [
    { id: "sign", label: "Sign your first client", why: "Clients earn the money you take ten percent of.", href: "/talent?chip=affordable", done: mine.length > 0 || state.offers.length > 0 },
    { id: "offer", label: "Answer an offer", why: "Accepting books them on a film. Declining keeps them free.", href: "/offers", done: state.offers.some((offer) => offer.status !== "pending") },
    { id: "week", label: "Press Next week", why: "Time only moves when you press it. Offers and results arrive as it does.", href: "/dashboard", done: Boolean(state.recap) },
    { id: "money", label: "See what you earned", why: "Commission lands when a client starts shooting. The Money tab shows where it came from.", href: "/finance", done: Object.values(state.books?.years ?? {}).some((year) => year.income > 0) },
  ];
}

export const GUIDE_INTRO = "You run a talent agency and keep ten percent of what your clients earn. Sign a client, get them work, and the agency grows. Doing well raises your reputation, which opens bigger names.";
