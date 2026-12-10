import { describe, expect, it } from "vitest";
import { createGame } from "@/engine/create";
import { fixtureCatalog } from "@/engine/fixture";
import { blankProject, castFromClient } from "@/engine/generate";
import { clientFromCatalog } from "@/engine/people";
import { addWeeks } from "@/engine/schedule";
import { backendBook } from "./backend-money";

function setup() {
  const catalog = fixtureCatalog();
  const state = createGame({ agencyName: "Ledger House", era: "today", seed: 3, catalog });
  const client = clientFromCatalog(catalog.actors[3]!, "player", state.date, null);
  const member = castFromClient(client, "Lead", 1, 1_000_000, 5, "Sam");
  member.backendStyle = "box_office";
  const project = blankProject(state, { id: "film_1", title: "Night Ferry", kind: "film", genres: ["Drama"], release: addWeeks(state.date, 20) });
  project.cast = [member];
  state.projects = [project];
  return { state, project, member };
}

describe("backend book", () => {
  it("lists points that are waiting for the film to open", () => {
    const { state, project } = setup();
    expect(backendBook(state)).toMatchObject([{ title: "Night Ferry", points: 5, opens: project.release, paid: 0, toCome: 0 }]);
  });

  it("splits commission into paid and still to come", () => {
    const { state, member } = setup();
    const base = { projectId: "film_1", personId: member.personId, name: member.name, kind: "backend" as const, commissionRate: 10 };
    state.payouts = [
      { ...base, id: "a", amount: 1_000_000, due: state.date, paid: true },
      { ...base, id: "b", amount: 500_000, due: addWeeks(state.date, 3), paid: false },
    ];
    expect(backendBook(state)).toMatchObject([{ paid: 100_000, toCome: 50_000, nextDue: addWeeks(state.date, 3) }]);
  });

  it("leaves out an actor who was cut from the film", () => {
    const { state, member } = setup();
    member.writtenOut = true;
    member.active = false;
    expect(backendBook(state)).toEqual([]);
  });
});
