import { describe, expect, it } from "vitest";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { clientFromCatalog } from "./people";
import { actorBusy, clashAt, firstOpenStart, productionWindow, setShootDates } from "./production-dates";
import { attachCast, chooseConcept, developProduction } from "./productions";
import { absWeek, addWeeks } from "./schedule";

function packaged() {
  const catalog = fixtureCatalog();
  let state = createGame({ agencyName: "Dates", era: "today", seed: 11, catalog });
  const client = clientFromCatalog(catalog.actors[0]!, "player", state.date, null);
  client.contract = { commission: 10, start: { ...state.date }, termYears: 3, exclusive: true, exitClause: false };
  state.clients = [client];
  state = developProduction(state, "Drama", "micro-indie", 10, 5).state;
  const id = state.productions![0]!.id;
  state = chooseConcept(state, id, 0).state;
  state.holds.push({ id: "h", personId: client.personId, start: addWeeks(state.date, 6), end: addWeeks(state.date, 20), reason: "Other work" });
  return { catalog, state, client, id };
}

describe("own production dates", () => {
  it("keeps the planned date as weeks pass", () => {
    const { state, id } = packaged();
    const planned = productionWindow(state, state.productions!.find((row) => row.id === id)!).shootStart;
    state.date = addWeeks(state.date, 2);
    expect(productionWindow(state, state.productions![0]!).shootStart).toEqual(planned);
  });

  it("moves the shoot so a busy client can be cast", () => {
    const { catalog, state, client, id } = packaged();
    expect(attachCast(state, catalog, id, client.personId, "Lead", 20_000).ok).toBe(false);
    const production = state.productions![0]!;
    const open = firstOpenStart(state, [actorBusy(state, client.personId, production)], 5)!;
    const later = firstOpenStart(state, [actorBusy(state, client.personId, production)], 5, absWeek(state.date) + 12)!;
    expect(open).toBeLessThanOrEqual(later);
    const moved = setShootDates(state, id, later);
    expect(moved.ok).toBe(true);
    expect(clashAt(actorBusy(moved.state, client.personId, moved.state.productions![0]), later, 5)).toBeNull();
    const cast = attachCast(moved.state, catalog, id, client.personId, "Lead", 20_000);
    expect(cast.ok).toBe(true);
    const back = setShootDates(cast.state, id, absWeek(state.date) + 10);
    expect(back.ok).toBe(false);
    expect(back.message).toContain(client.name);
  });
});
