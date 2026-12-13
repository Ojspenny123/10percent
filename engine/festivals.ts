import { clamp } from "./people";
import { absWeek } from "./schedule";
import type { GameDate, GameState, Project } from "./types";

/** What each festival likes. The fit is added to a film's score at the selection meeting. */
export const FESTIVAL_PROFILE: Record<string, { likes: string; fit: (project: Project) => number }> = {
  sundance: {
    likes: "Small, odd, personal films. Micro and indie budgets do best, and mid-budget films struggle.",
    fit: (p) => (p.budgetTier === "micro-indie" ? 9 : p.budgetTier === "indie" ? 5 : -7),
  },
  cannes: {
    likes: "Directors with a name for serious work. Acclaim counts for more than a script alone.",
    fit: (p) => (p.directorAcclaim - 60) * 0.25 + (p.budgetTier === "micro-indie" ? -2 : 0),
  },
  venice: {
    likes: "Bold, strange, auteur films. Acclaim and a strong script both help.",
    fit: (p) => (p.directorAcclaim - 58) * 0.15 + (p.scriptQuality - 62) * 0.15,
  },
  tiff: {
    likes: "Crowd-pleasers that could also win audiences. A strong script is what counts.",
    fit: (p) => (p.scriptQuality - 60) * 0.3,
  },
};

/** The next time the festival is on, as a date. */
export function nextFestival(state: GameState, week: number): GameDate {
  const year = state.date.week <= week ? state.date.year : state.date.year + 1;
  return { year, week };
}

/** Whether the festival comes before the film opens, so there is something to premiere. */
export function festivalBeforeRelease(state: GameState, project: Project, week: number): boolean {
  return absWeek(nextFestival(state, week)) < absWeek(project.release);
}

export function festivalScore(project: Project, festivalId: string, luck: number): number {
  const lead = project.cast.reduce((best, c) => Math.max(best, c.talent), 40);
  const fit = FESTIVAL_PROFILE[festivalId]?.fit(project) ?? 0;
  return project.scriptQuality * 0.5 + project.directorAcclaim * 0.3 + lead * 0.2 + fit + luck;
}

/**
 * A festival premiere changes how a film opens: reviewers and buyers see it first.
 * A top prize is rare and lifts the director and the film for good.
 */
export function premiereEffects(project: Project, score: number, topPrize: boolean): string {
  const boost = topPrize ? 1.45 : score >= 78 ? 1.2 : 1.1;
  project.releaseBoost = Math.round((project.releaseBoost ?? 1) * boost * 100) / 100;
  project.directorAcclaim = clamp(project.directorAcclaim + (topPrize ? 8 : 3), 1, 99);
  project.scriptQuality = clamp(project.scriptQuality + (topPrize ? 3 : 1), 1, 99);
  return topPrize ? "Top prize. Buyers and critics are calling it the film of the festival." : score >= 78 ? "A strong reception. Distributors are talking about the opening." : "A warm reception.";
}
