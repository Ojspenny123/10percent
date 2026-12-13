import { BUDGETS } from "./constants";
import { packageCost, weeklyOverhead } from "./money";
import type { BudgetTier, FinancePlan, GameState, MarketingPush, Production, WaterfallLine } from "./types";

/** Bump when the way an own picture pays back changes, so saves are corrected once. */
export const PRODUCTION_MODEL = 3;

/** Territory, airline and TV sales an own film makes without you doing anything. Home video and streaming licences are sold by the player on top. */
export const OWN_FILM_AFTERMARKET: Record<BudgetTier, number> = { "micro-indie": 0.8, indie: 0.9, mid: 1.1, studio: 1.1, tentpole: 1.3 };

export const PUSH_SPEND: Record<MarketingPush, number> = { lean: 0.6, standard: 1, event: 1.6 };

/** Studio partnership: the studio pays for everything, you get a fee now and a cut of the profit. */
export const PARTNER_FEE = 0.05;
export const PARTNER_CUT = 0.3;

export type FinanceQuote = {
  plan: FinancePlan;
  /** Cost of making the film, before marketing. */
  negative: number;
  marketing: number;
  /** What leaves the agency's account today. */
  upfront: number;
  /** Put up by investors or the studio. Never repaid out of pocket. */
  funded: number;
  /** Borrowed. Repaid first out of the takings. */
  loan: number;
  investorShare: number;
  /** Cash needed to take this plan, so rent survives the shoot. */
  needed: number;
  affordable: boolean;
  /** Paid to you when the film is greenlit. */
  producerFee: number;
};

export function filmCosts(state: GameState, production: Production): { negative: number; marketing: number; saved: number } {
  const cast = production.cast.reduce((sum, member) => sum + member.fee, 0);
  const cost = packageCost({ tier: production.tier, cast, director: production.directorFee, marketing: 0 });
  const full = cost.total;
  const negative = Math.round(full * (state.agency.upgrades?.includes("edit_bay") ? 0.92 : 1));
  return { negative, marketing: Math.round(full * BUDGETS[production.tier].marketing * PUSH_SPEND[production.push ?? "standard"]), saved: full - negative };
}

export function financeQuote(state: GameState, production: Production, plan: FinancePlan): FinanceQuote {
  const { negative, marketing } = filmCosts(state, production);
  const loan = plan === "loan" ? negative - Math.round(negative * 0.35) : 0;
  const funded = plan === "investors" ? negative - Math.round(negative * 0.4) : plan === "studio" ? Math.round(negative * 0.7) : 0;
  const investorShare = plan === "investors" ? 0.5 : plan === "studio" ? 0.4 : 0;
  const rent = weeklyOverhead(state) * Math.max(8, production.shootWeeks);
  if (plan === "partner") {
    const producerFee = Math.round(negative * PARTNER_FEE);
    return { plan, negative, marketing, upfront: 0, funded: negative, loan: 0, investorShare: 1 - PARTNER_CUT, needed: rent, affordable: production.tier !== "micro-indie" && production.tier !== "indie" && state.agency.cash >= 0, producerFee };
  }
  const upfront = negative - loan - funded + marketing;
  const needed = upfront + rent;
  return { plan, negative, marketing, upfront, funded, loan, investorShare, needed, affordable: state.agency.cash >= needed, producerFee: 0 };
}

export type Settlement = {
  /** The agency's own money in the picture. */
  spent: number;
  /** Money that comes back to the agency. Never negative. */
  back: number;
  /** Taken out of the takings by the lender before the agency sees anything. */
  loanRepaid: number;
  /** Still owed to the lender after the takings. Repaid weekly. */
  loanLeft: number;
  /** The agency's real profit or loss on the picture. */
  net: number;
};

/**
 * Turns the waterfall's bottom line into cash. The agency paid its part of the budget and
 * marketing when the film was financed, so takings first give that money back.
 */
export function settleFilm(input: {
  /** What the waterfall leaves after every cost, including marketing and the budget. */
  surplus: number;
  budget: number;
  marketing: number;
  funded: number;
  loanPrincipal: number;
  loanBalance: number;
  /** Marketing paid for but never spent, because the film was sold. */
  unspent?: number;
}): Settlement {
  const { surplus, budget, marketing } = input;
  const funded = Math.min(budget, Math.max(0, input.funded));
  const shortfall = Math.max(0, -surplus);
  // Backers share a loss on the production cost in proportion to what they put in.
  const backersGet = budget > 0 ? (funded * Math.max(0, budget - shortfall)) / budget : 0;
  const producerSide = surplus >= 0 ? marketing + budget - funded + surplus : Math.max(0, marketing + budget - shortfall - backersGet);
  const unspent = input.unspent ?? 0;
  const loanRepaid = Math.round(Math.min(Math.max(0, input.loanBalance), producerSide));
  const back = Math.round(producerSide - loanRepaid + unspent);
  const loanLeft = Math.max(0, Math.round(input.loanBalance - loanRepaid));
  const spent = Math.max(0, Math.round(marketing + unspent + budget - funded - input.loanPrincipal));
  return { spent, back, loanRepaid, loanLeft, net: back - spent - loanLeft };
}

export function settlementLines(settlement: Settlement): WaterfallLine[] {
  return [
    ...(settlement.loanRepaid > 0 ? [{ label: "Loan paid back from the takings", amount: -settlement.loanRepaid, note: "The lender is paid before you." }] : []),
    { label: "You put in", amount: -settlement.spent, note: "Your share of the budget and marketing, paid when the film was financed." },
    { label: "Coming back to you", amount: settlement.back, note: "Paid into the agency over the next months." },
    ...(settlement.loanLeft > 0 ? [{ label: "Loan still owed", amount: -settlement.loanLeft, note: "The takings did not cover it. It is repaid weekly." }] : []),
    { label: "Agency profit", amount: settlement.net, note: settlement.net >= 0 ? "Commission on client fees is separate." : "The film lost money. This is all of it, with nothing more to pay." },
  ];
}
