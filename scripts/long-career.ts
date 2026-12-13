/* eslint-disable @typescript-eslint/no-explicit-any */
// Plays a long career on autopilot and prints one line a year. Usage: npx tsx scripts/long-career.ts [years] [seed]
import { writeFileSync } from "node:fs";
import { readFileSync } from "node:fs";
import { acceptOffer, actorFit, advanceWeeks, createGame, isEligible, ERA_START, scheduleConflict, shootEnd, signClient } from "../engine";
import { toCatalogPerson } from "../lib/catalog-person";

const raw = JSON.parse(readFileSync(process.env.PEOPLE ?? "/tmp/people.json", "utf8"));
const rows = Array.isArray(raw) ? raw : [...raw.actors, ...raw.directors];
const people = rows.map((r: any) => (r.tmdbId ? toCatalogPerson(r) : r));
const catalog = { actors: people.filter((p: any) => p.department === "Acting"), directors: people.filter((p: any) => p.department === "Directing") };
const years = Number(process.argv[2] ?? 30);
const seed = Number(process.argv[3] ?? 11);
let s = createGame({ agencyName: "Long", era: "today", seed, catalog });
const t0 = Date.now();
const fails = new Map<string, number>();
for (let y = 0; y < years; y++) {
  for (let w = 0; w < 52; w++) {
    // sign when the roster is thin
    const mine = s.clients.filter((c) => c.agency === "player");
    if (mine.length < 14 && w % 4 === 0) {
      const taken = new Set(s.clients.map((c) => c.personId));
      const pool = catalog.actors.filter((a: any) => a.profilePath && !taken.has(a.id) && isEligible(a, "today", s.date.year)).slice(0, 400);
      for (const a of pool.slice(w, w + 25)) { const r = signClient(s, catalog, a.id, { commission: 6, years: 3, exclusive: false, exitClause: true }); if (r.ok) { s = r.state; break; } fails.set(r.message.replace(/[A-Z][a-z]+ [A-Z][a-z\-]+/g, "X"), (fails.get(r.message.replace(/[A-Z][a-z]+ [A-Z][a-z\-]+/g, "X")) ?? 0) + 1); }
    }
    for (const offer of s.offers) {
      if (offer.status !== "pending") continue;
      const project = s.projects.find((p) => p.id === offer.projectId);
      const client = s.clients.find((c) => c.personId === offer.personId && c.agency === "player");
      if (!project || !client || scheduleConflict(s, client.personId, project.prepStart, shootEnd(project), project.id)) continue;
      if (actorFit(client, project, offer.fee, offer.billing, offer.role).score < 40) continue;
      const r = acceptOffer(s, offer.id, true); if (r.ok) s = r.state;
    }
    s = advanceWeeks(s, catalog, 1, { autoResolveEvents: true }).state;
  }
  const mine = s.clients.filter((c) => c.agency === "player");
  const wins = s.awards.filter((a: any) => a.won && mine.some((c) => c.personId === a.personId)).length;
  const old = s.clients.filter((c: any) => !c.retired && c.birthday && s.date.year - Number(c.birthday.slice(0, 4)) >= 80).length;
  const top = s.clients.filter((c: any) => c.fame === "Icon" || c.fame === "A-list").length;
  console.log(`y${y + 1} ${s.date.year} cash ${(s.agency.cash / 1e6).toFixed(1)}M rep ${s.agency.reputation} clients ${mine.length}/${s.clients.length} projects ${s.projects.length} awards ${s.awards.length} mine ${wins} ledger ${s.ledger.length} over80 ${old} top ${top} ${Math.round((Date.now() - t0) / 1000)}s size ${(JSON.stringify(s).length / 1e6).toFixed(1)}MB`);
}

console.log([...fails.entries()].sort((a, b) => b[1] - a[1]).slice(0, 8));
writeFileSync(process.env.OUT ?? "/tmp/long-state.json", JSON.stringify(s));
