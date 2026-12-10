import { describe, expect, it } from "vitest";
import { seriesRun } from "./series-runs";
import type { CastMember, GameState, Project, Season } from "./types";

const season = (number: number, extra: Partial<Season> = {}) =>
  ({ number, episodes: 8, episodesAired: 8, viewership: [2_000_000], renewal: "renewed", premiere: { year: 2026, week: 1 }, ...extra }) as Season;
const show = (seasons: Season[], extra: Partial<Project> = {}) => ({ id: "s", title: "Harbour", seasons, ...extra }) as unknown as Project;
const actor = (extra: Partial<CastMember> = {}) => ({ personId: 1, name: "Ann", active: true, writtenOut: false, ...extra }) as CastMember;
const state = { date: { year: 2027, week: 1 }, offers: [], inbox: [] } as unknown as GameState;

describe("a TV run on the career screen", () => {
  it("counts seasons and episodes and says why a show was cancelled", () => {
    const run = seriesRun(state, show([season(1), season(2, { renewal: "cancelled" })]), actor({ active: false }));
    expect(run).toMatchObject({ seasons: "Seasons 1-2", episodes: 16, aired: 16, over: true });
    expect(run.why).toBe("Show cancelled after season 2, which averaged 2.0M viewers");
  });

  it("stops counting when the actor was written out", () => {
    const run = seriesRun(state, show([season(1), season(2)]), actor({ writtenOut: true, active: false, lastSeason: 1, exit: "The show wrote the character out" }));
    expect(run).toMatchObject({ seasons: "Season 1", episodes: 8, showSeasons: 2, why: "The show wrote the character out after season 1" });
  });

  it("shows a run that is still going", () => {
    expect(seriesRun(state, show([season(1)]), actor())).toMatchObject({ over: false, why: "Still on the show" });
  });

  it("shows no episodes for a pilot that was passed", () => {
    const run = seriesRun(state, show([season(1, { episodesAired: 0 })], { cancelled: true, pilot: { status: "passed" } } as Partial<Project>), actor({ active: false }));
    expect(run).toMatchObject({ seasons: "None", episodes: 0, why: "The pilot was not picked up" });
  });
});
