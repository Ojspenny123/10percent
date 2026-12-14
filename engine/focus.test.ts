import { describe, expect, it } from "vitest";
import { createGame } from "./create";
import { fixtureCatalog } from "./fixture";
import { directingShare, setFocus } from "./focus";
import { signClient } from "./actions";
import { advanceWeeks } from "./turn";
import { addWeeks } from "./schedule";

const catalog = fixtureCatalog();

function withClient() {
  let state = createGame({ agencyName: "Xx", era: "today", seed: 71, catalog });
  const signed = signClient(state, catalog, catalog.actors[0]!.id, { commission: 10, years: 1, exclusive: true, exitClause: true });
  expect(signed.ok).toBe(true);
  state = signed.state;
  return { state, id: catalog.actors[0]!.id };
}

describe("acting and directing focus", () => {
  it("sets the share and the label", () => {
    const { state, id } = withClient();
    const a = setFocus(state, id, 80);
    expect(a.ok).toBe(true);
    const client = a.state.clients.find((row) => row.personId === id)!;
    expect(directingShare(client)).toBe(80);
    expect(client.primaryFocus).toBe("Director");
    const b = setFocus(a.state, id, 40);
    expect(b.state.clients.find((row) => row.personId === id)!.primaryFocus).toBe("Both");
    const c = setFocus(b.state, id, 0);
    expect(c.state.clients.find((row) => row.personId === id)!.primaryFocus).toBe("Actor");
  });

  it("refuses someone who is not yours", () => {
    const { state } = withClient();
    expect(setFocus(state, 999999, 50).ok).toBe(false);
  });

  it("warns as a contract runs out", () => {
    const { state, id } = withClient();
    const seen: string[] = [];
    let s = state;
    for (let week = 0; week < 54; week++) {
      const before = s.inbox.length;
      s = advanceWeeks(s, catalog, 1, { autoResolveEvents: true }).state;
      for (const item of s.inbox.slice(0, Math.max(0, s.inbox.length - before))) if (item.title.includes("contract ends")) seen.push(item.body);
    }
    expect(seen.length).toBeGreaterThanOrEqual(4);
    expect(seen.some((line) => line.startsWith("Six months"))).toBe(true);
    expect(seen.some((line) => line.startsWith("One week"))).toBe(true);
    void addWeeks; void id;
  });
});
