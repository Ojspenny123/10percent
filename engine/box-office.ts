import { absWeek } from "./schedule";
import type { GameDate, GameState, Project } from "./types";

/**
 * A film's run is worked out on release day, but it is only counted as the weeks
 * pass. Everything on screen reads the takings through here.
 */
export type Takings = {
  /** Week of the run we are in, from 1. */
  week: number;
  weeks: number;
  /** Still in cinemas, so the numbers will keep moving. */
  running: boolean;
  weekly: number[];
  thisWeek: number;
  domestic: number;
  international: number;
  total: number;
};

export function takings(project: Project, date: GameDate): Takings {
  const run = project.weeklyGross ?? [];
  const weeks = run.length;
  const elapsed = absWeek(date) - absWeek(project.release);
  const done = project.historical || weeks === 0 || elapsed >= weeks - 1;
  const week = done ? weeks : Math.max(1, elapsed + 1);
  const weekly = run.slice(0, week);
  const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);
  const share = done ? 1 : sum(weekly) / Math.max(1, sum(run));
  const domestic = Math.round((project.domesticTotal ?? 0) * share);
  const international = Math.round((project.internationalTotal ?? 0) * share);
  return {
    week,
    weeks,
    running: !done && project.totalGross != null,
    weekly,
    thisWeek: weekly[weekly.length - 1] ?? 0,
    domestic,
    international,
    total: done ? project.totalGross ?? 0 : domestic + international,
  };
}

/** Tells you the final figure once one of your films leaves cinemas. */
export function closeRuns(state: GameState): void {
  for (const project of state.projects) {
    if (project.kind !== "film" || !project.playerInvolved || project.historical || project.cancelled || !project.totalGross) continue;
    const weeks = project.weeklyGross?.length ?? 0;
    if (weeks === 0 || absWeek(state.date) - absWeek(project.release) !== weeks - 1) continue;
    state.news.unshift({
      id: `news_run_${project.id}`,
      date: { ...state.date },
      headline: `${project.title} finishes its run`,
      body: `${Math.round(project.totalGross).toLocaleString("en-US")} worldwide after ${weeks} weeks. Verdict: ${project.profitLabel}.`,
    });
  }
}
