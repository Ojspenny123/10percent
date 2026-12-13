/* eslint-disable @typescript-eslint/no-explicit-any */
// Makes own films at every size on autopilot and prints what they cost and earn. Usage: npx tsx scripts/own-films-money.ts [seeds]
import { fillCast } from "../engine/casting-fill";
import { createGame } from "../engine/create";
import { fixtureCatalog } from "../engine/fixture";
import { attachCast, attachDirector, chooseConcept, chooseDistribution, developProduction, financeProduction } from "../engine/productions";
import { advanceWeeks } from "../engine/turn";
import { forecastFilm } from "../engine/studio";
import { sellAftermarket } from "../engine/productions";
import { aftermarketRows, inputFor } from "../engine/aftermarket";
import { quotePackage } from "../engine/money";

const catalog = fixtureCatalog();
const seeds = Number(process.argv[2] ?? 8);
const plans = (process.argv[3] ?? "cash").split(",");
for (const plan of plans) for (const tier of ["micro-indie", "indie", "mid", "studio", "tentpole"] as const) {
  const rows: any[] = [];
  for (let seed = 1; seed <= seeds; seed++) {
    let s = createGame({ agencyName: "Lab", era: "today", seed: seed * 7, catalog });
    s.agency.cash = 900_000_000; s.agency.reputation = 95;
    s = developProduction(s, process.env.GENRE ?? "Drama", tier, 8, 8).state;
    const prod0 = s.productions?.[0]; if (!prod0) continue;
    const id = prod0.id;
    s = chooseConcept(s, id, 0).state;
    s = attachDirector(s, catalog, id, catalog.directors[seed % catalog.directors.length]!.id).state;
    const lead = catalog.actors[seed % 20]!;
    const q = quotePackage({ fame: "Known" as any, role: "Lead", tier, filmStar: 60, genre: "Drama" });
    s = attachCast(s, catalog, id, lead.id, "Lead", q.fee).state;
    s = fillCast(s, catalog, id).state;
    const fc = forecastFilm(s, s.productions![0]!, plan as any)!;
    const fin = financeProduction(s, id, plan as any);
    if (!fin.ok) { rows.push({ err: fin.message.slice(0, 50) }); continue; }
    s = chooseDistribution(fin.state, id, "theatrical").state;
    for (let w = 0; w < 160; w++) { s = advanceWeeks(s, catalog, 1, { autoResolveEvents: true }).state; if (s.productions?.[0]?.stage === "released") break; }
    let pr = s.productions![0]!;
    if (pr.stage === "released") { s = advanceWeeks(s, catalog, 45, { autoResolveEvents: true }).state; pr = s.productions![0]!; }
    const pjx = s.projects.find((p) => p.id === pr.projectId)!;
    let sold = 0;
    if (pr.stage === "released") for (const row of aftermarketRows(inputFor(pr, pjx))) { const best = [...row.options].sort((a, b) => (b.price - b.cost) - (a.price - a.cost))[0]!; const r = sellAftermarket(s, pr.id, row.kind, best.id); if (r.ok) { s = r.state; sold += best.price - best.cost; } }
    pr = s.productions![0]!;
    const pj = s.projects.find((p) => p.id === pr.projectId)!;
    rows.push({ budget: pr.budget, mkt: pj.marketing, gross: pj.totalGross ?? 0, stream: pj.streamingTotal ?? 0, net: pr.settlement?.net ?? NaN, spent: pr.settlement?.spent ?? NaN, stage: pr.stage, sold, tot: (pr.settlement?.net ?? 0) + sold, fl: fc.low.profit, fm: fc.likely.profit, fh: fc.high.profit, fg: fc.likely.gross });
  }
  const ok = rows.filter((r) => r.stage === "released");
  const avg = (k: string) => Math.round(ok.reduce((a, r) => a + r[k], 0) / Math.max(1, ok.length) / 1000);
  const roi = ok.map((r) => r.tot / Math.max(1, r.spent)).sort((a, b) => a - b);
  const merch = (k:string)=>avg(k);
  console.log(`forecast likely gross ${merch("fg")}K profit low/likely/high ${merch("fl")}/${merch("fm")}/${merch("fh")}K`);
  console.log(`${plan.padEnd(9)} ${tier.padEnd(11)} released ${ok.length}/${rows.length} budget ${avg("budget")}K mkt ${avg("mkt")}K gross ${avg("gross")}K stream ${avg("stream")}K spent ${avg("spent")}K net ${avg("net")}K sold ${avg("sold")}K  ROI median ${roi[Math.floor(roi.length / 2)]?.toFixed(2)} min ${roi[0]?.toFixed(2)} max ${roi[roi.length - 1]?.toFixed(2)}`, rows.filter((r) => r.err).map((r) => r.err)[0] ?? "");
}
