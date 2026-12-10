import { describe, expect, it } from "vitest";
import { signClient } from "@/engine/actions";
import { createGame } from "@/engine/create";
import { fixtureCatalog } from "@/engine/fixture";
import { spawnFilm } from "@/engine/generate";
import { absWeek, addWeeks } from "@/engine/schedule";
import { clientCalendar, clientGlance, monthHeadings } from "./calendar";

function signed() {
  const catalog = fixtureCatalog();
  const game = createGame({ agencyName: "Diary", era: "today", seed: 3, catalog });
  for (const person of catalog.actors) {
    const result = signClient(game, catalog, person.id, { commission: 10, years: 2, exclusive: true, exitClause: true });
    if ("state" in result && result.state.clients.some((row) => row.personId === person.id && row.agency === "player")) {
      return { state: result.state, id: person.id };
    }
  }
  throw new Error("nobody would sign");
}

describe("client calendar", () => {
  it("covers twelve months from the current one, then the twelve after", () => {
    const { state, id } = signed();
    const now = clientCalendar(state, id);
    const later = clientCalendar(state, id, 1);
    expect(now).toHaveLength(12);
    expect(now[0]!.weeks.map((week) => week.abs)).toContain(absWeek(state.date));
    expect(now.flatMap((month) => month.weeks)).toHaveLength(52);
    expect(later[0]!.weeks[0]!.abs).toBe(now[11]!.weeks.at(-1)!.abs + 1);
  });

  it("marks held weeks and the end of the contract", () => {
    const { state, id } = signed();
    state.holds.push({ id: "h1", personId: id, start: addWeeks(state.date, 2), end: addWeeks(state.date, 4), reason: "Family leave", kind: "personal" });
    const months = [...clientCalendar(state, id), ...clientCalendar(state, id, 1), ...clientCalendar(state, id, 2)];
    const held = months.flatMap((month) => month.weeks).filter((week) => week.job?.title === "Family leave");
    expect(held.map((week) => week.abs - absWeek(state.date))).toEqual([2, 3, 4]);
    expect(months.flatMap((month) => month.notes).some((note) => note.startsWith("Contract with you ends"))).toBe(true);
  });

  it("says in a sentence whether a client is free, and what is next", () => {
    const { state, id } = signed();
    const today = absWeek(state.date);
    expect(clientGlance(state, id, today, 26)).toMatchObject({ free: true, now: "Free now", next: "Nothing booked" });
    state.holds.push({ id: "h1", personId: id, start: addWeeks(state.date, 3), end: addWeeks(state.date, 5), reason: "Family leave", kind: "personal" });
    expect(clientGlance(state, id, today, 26).next).toMatch(/^Family leave starts /);
    state.holds[state.holds.length - 1]!.start = state.date;
    expect(clientGlance(state, id, today, 26)).toMatchObject({ free: false });
    expect(monthHeadings(today, 26).reduce((sum, month) => sum + month.span, 0)).toBe(26);
  });

  it("shows an unanswered offer as an offer, not a booking", () => {
    const { state, id } = signed();
    const catalog = fixtureCatalog();
    const client = state.clients.find((row) => row.personId === id)!;
    const film = spawnFilm(state, catalog, { openFor: { client, role: "Lead", billing: 1 } })!;
    if (!state.projects.includes(film)) state.projects.push(film);
    const today = absWeek(state.date);
    const glance = clientGlance(state, id, today, 104);
    expect(new Set(glance.weeks.filter((week) => week.job).map((week) => week.job!.kind))).toEqual(new Set(["offer"]));
    expect(glance).toMatchObject({ free: true, next: "Nothing booked. 1 offer waiting for your answer" });
  });
});
