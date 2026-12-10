import { describe, expect, it } from "vitest";
import { applyEventChoice, signClient } from "./actions";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { advanceWeeks } from "./turn";
import type { GameState } from "./types";

const catalog = fixtureCatalog();

function courted(seed: number, filmStar: number): { state: GameState; personId: number } {
  let state = createGame({ agencyName: "Paper Lantern", era: "today", seed, catalog });
  const personId = catalog.actors.find((actor) => !state.clients.some((client) => client.personId === actor.id))!.id;
  state = signClient(state, catalog, personId, { commission: 10, years: 4, exclusive: true, exitClause: true }).state;
  const client = state.clients.find((row) => row.personId === personId)!;
  client.filmStar = filmStar;
  client.stats.starPower = filmStar;
  client.stats.buzz = filmStar;
  state.events.unshift({ id: "evt_f", type: "franchise", personId, date: { ...state.date }, expires: { year: state.date.year + 1, week: 1 }, title: "A franchise is sniffing around", body: "", choices: [{ id: "encourage_franchise", label: "Take the meeting", hint: "" }] });
  const result = applyEventChoice(state, "evt_f", "encourage_franchise");
  expect(result.message).toContain("The studio answers around");
  return { state: result.state, personId };
}

function answer(seed: number, filmStar: number) {
  const booked = courted(seed, filmStar);
  const { personId } = booked;
  let { state } = booked;
  for (let week = 0; week < 5; week++) state = advanceWeeks(state, catalog, 1, { autoResolveEvents: true }).state;
  const name = state.clients.find((row) => row.personId === personId)!.name;
  const heard = state.inbox.filter((item) => item.title === `The studio passed on ${name}` || item.title.startsWith(`They want ${name}:`) || item.title.includes("franchise fell through"));
  const offer = state.offers.find((row) => row.personId === personId && state.projects.find((project) => project.id === row.projectId)?.franchiseStarter);
  return { heard, offer, waiting: state.franchiseMeetings?.some((meeting) => meeting.personId === personId) };
}

describe("a franchise meeting", () => {
  it("always ends in an answer", () => {
    for (const [seed, star] of [[3, 20], [4, 55], [5, 95], [6, 95], [7, 95]] as const) {
      const result = answer(seed, star);
      expect(result.waiting).toBeFalsy();
      expect(result.heard.length).toBeGreaterThan(0);
    }
  }, 60_000);

  it("brings real offers to stars and a reason to everyone else", () => {
    const stars = [11, 12, 13, 14, 15].map((seed) => answer(seed, 95));
    expect(stars.some((result) => result.offer)).toBe(true);
    const nobodies = [21, 22, 23, 24, 25].map((seed) => answer(seed, 15));
    expect(nobodies.some((result) => result.heard.some((item) => item.body.includes("because")))).toBe(true);
  }, 90_000);
});
