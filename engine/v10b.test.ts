import { describe, expect, it } from "vitest";
import { applyEventChoice, submitFestival } from "./actions";
import { createGame } from "./create";
import { festivalScore, premiereEffects } from "./festivals";
import { fixtureCatalog } from "./fixture";
import { spawnFilm } from "./generate";
import { tickRivals } from "./rivals";
import { advanceWeeks } from "./turn";

const catalog = fixtureCatalog();
const fresh = (seed: number) => {
  const state = createGame({ agencyName: "Envelope", era: "today", seed, catalog });
  state.agency.cash = 1_000_000;
  const client = state.clients[0]!;
  client.agency = "player";
  client.contract = { commission: 10, start: { ...state.date }, termYears: 3, exclusive: false, exitClause: false };
  return { state, client };
};
const event = (state: ReturnType<typeof fresh>["state"], personId: number, type: string, ids: string[]) => {
  state.events.unshift({ id: `evt_t_${type}`, type: type as never, title: type, body: "", personId, date: { ...state.date }, expires: { ...state.date }, choices: ids.map((id) => ({ id, label: id, hint: "" })) } as never);
  return `evt_t_${type}`;
};

describe("festivals", () => {
  it("fits films to the festival and lifts the opening after a premiere", () => {
    const { state } = fresh(21);
    spawnFilm(state, catalog, { forceTier: "micro-indie" });
    const film = state.projects[state.projects.length - 1]!;
    film.directorAcclaim = 60;
    const small = festivalScore(film, "sundance", 0);
    film.budgetTier = "mid";
    expect(festivalScore(film, "sundance", 0)).toBeLessThan(small);
    const before = film.releaseBoost ?? 1;
    premiereEffects(film, 90, true);
    expect(film.releaseBoost!).toBeGreaterThan(before * 1.4);
  });

  it("refuses a festival that comes after the film opens", () => {
    const { state, client } = fresh(22);
    spawnFilm(state, catalog, { forceTier: "indie" });
    const film = state.projects[state.projects.length - 1]!;
    film.playerInvolved = true;
    film.release = { year: state.date.year, week: Math.min(52, state.date.week + 1) };
    const result = submitFestival(state, film.id, "cannes", "Cannes Film Festival", 20);
    expect(client).toBeTruthy();
    expect(result.ok).toBe(false);
  });
});

describe("genre fashions", () => {
  it("starts and ends fashions over the years, with headlines", () => {
    const { state } = fresh(23);
    let s = state;
    const seen = new Set<string>();
    for (let y = 0; y < 10; y++) {
      s = advanceWeeks(s, catalog, 52, { autoResolveEvents: true }).state;
      for (const f of s.fashions ?? []) seen.add(`${f.genre}${f.dir}${f.from}`);
    }
    expect(seen.size).toBeGreaterThanOrEqual(3);
    for (const f of s.fashions ?? []) expect(f.until).toBeGreaterThanOrEqual(f.from + 2);
  }, 60_000);
});

describe("client lives", () => {
  it("lets a burnt-out client rest or be pushed until they break", () => {
    const { state, client } = fresh(24);
    const id = event(state, client.personId, "burnout", ["rest", "push_on"]);
    applyEventChoice(state, id, "push_on", catalog);
    expect(client.strain).toBe(1);
    const second = event(state, client.personId, "burnout2", ["rest", "push_on"]);
    applyEventChoice(state, second, "push_on", catalog);
    expect(client.strain).toBe(2);
    const loyalty = client.loyalty;
    const b = event(state, client.personId, "breakdown", ["clear_calendar", "cover_quietly", "move_on"]);
    applyEventChoice(state, b, "clear_calendar", catalog);
    expect(client.strain).toBe(0);
    expect(client.loyalty).toBeGreaterThan(loyalty);
    expect(state.holds.some((h) => h.personId === client.personId && h.reason === "Recovery")).toBe(true);
  });

  it("a comeback push costs money and lifts buzz", () => {
    const { state, client } = fresh(25);
    client.stats.buzz = 10;
    const cash = state.agency.cash;
    const id = event(state, client.personId, "comeback", ["comeback_push", "reinvent_tv", "wait_it_out"]);
    applyEventChoice(state, id, "comeback_push", catalog);
    expect(state.agency.cash).toBe(cash - 40_000);
    expect(client.stats.buzz).toBeGreaterThan(30);
  });
});

describe("rival bids", () => {
  it("a good offer can draw a rival, and the part goes if you wait", () => {
    const { state, client } = fresh(26);
    spawnFilm(state, catalog, { forceTier: "studio" });
    const film = state.projects[state.projects.length - 1]!;
    state.offers.push({ id: "offer_t", projectId: film.id, personId: client.personId, role: "Lead", character: "The Lead", fee: 900_000, billing: 1, status: "pending", created: { year: state.date.year, week: 1 }, expires: { year: state.date.year + 1, week: 1 } } as never);
    state.date = { year: state.date.year, week: 10 };
    let bid = false;
    for (let i = 0; i < 80 && !bid; i++) {
      state.date = { year: state.date.year, week: 10 + (i % 30) };
      state.seed += 7;
      tickRivals(state);
      bid = Boolean(state.offers.find((o) => o.id === "offer_t")?.rivalBid);
    }
    expect(bid).toBe(true);
    const offer = state.offers.find((o) => o.id === "offer_t")!;
    state.date = { year: offer.rivalBid!.until.year, week: offer.rivalBid!.until.week };
    tickRivals(state);
    expect(offer.status).toBe("expired");
  });
});

describe("agents and events", () => {
  it("an agent on full autonomy settles trouble for their client, and one that asks does not", () => {
    for (const autonomy of ["full", "important"] as const) {
      const { state, client } = fresh(31);
      state.agents = [{ id: "ag1", name: "Dana Reyes", tier: "Agent", specialty: "Film", genre: "Drama", negotiation: 50, network: 50, judgement: 50, loyalty: 50, salary: 1000, capacity: 5, earnings: 0, autonomy, feeThreshold: 1_000_000 } as never];
      client.agentId = "ag1";
      state.events.unshift({ id: "evt_a", type: "scandal", title: "A messy story", body: "", personId: client.personId, date: { ...state.date }, expires: { year: state.date.year + 1, week: 1 }, choices: [{ id: "apologize", label: "a", hint: "" }, { id: "ignore", label: "b", hint: "" }, { id: "spin", label: "c", hint: "" }] } as never);
      const after = advanceWeeks(state, catalog, 1).state;
      const settled = after.events.find((e) => e.id === "evt_a")?.resolved;
      if (autonomy === "full") expect(settled).toBe("spin");
      else expect(settled).toBeFalsy();
    }
  });
});
