"use client";

import Link from "next/link";
import { redirect } from "next/navigation";
import { emergencyLoanAction, libraryAction } from "@/lib/local/actions";
import { Line } from "@/components/charts";
import { ProfitTables } from "@/components/profit";
import { Card, PageHeader, buttonClass } from "@/components/ui";
import { cashWarning, formatDate, incomeTimeline, netWorth, projectedBonus, staffWeekly, yearNet } from "@/engine";
import { backendBook } from "@/lib/backend-money";
import { backendLabel, money } from "@/lib/format";
import { useQuery, useActive } from "@/lib/local/provider";
import { monthly, profitAndLoss, type Range } from "@/lib/pnl";

const SPLIT = [
  ["film", "Upfront commissions"],
  ["backend", "Backend commissions"],
  ["bonus", "Bonuses"],
  ["series", "Series"],
  ["pilot", "Pilots"],
  ["production", "Own productions"],
] as const;

export default function FinancePage() {
  const query = useQuery() as { notice?: string; error?: string; range?: string };
  const active = useActive();
  if (!active) redirect("/");
  const { state } = active;
  const worth = netWorth(state);
  const warning = cashWarning(state);
  const timeline = incomeTimeline(state);
  const totals = Object.fromEntries(SPLIT.map(([bucket]) => [bucket, 0])) as Record<(typeof SPLIT)[number][0], number>;
  for (const entry of state.ledger) {
    if (entry.amount === 0) continue;
    const bucket = entry.bucket ?? "other";
    if (bucket in totals) totals[bucket as keyof typeof totals] += entry.amount;
  }
  const range: Range = query.range === "year" || query.range === "12m" ? query.range : "4w";
  const pnl = profitAndLoss(state, range);
  const months = monthly(state);
  const peak = Math.max(1, ...months.flatMap((row) => [row.inn, row.out]));
  const rangeLabel = range === "4w" ? "Last 4 weeks" : range === "year" ? "This year" : "Last 12 months";
  const book = backendBook(state);
  const pending = (state.payouts ?? []).filter((payout) => !payout.paid);
  const forecast = pending.reduce((sum, payout) => sum + (payout.kind === "profit" ? payout.amount : Math.round(payout.amount * payout.commissionRate / 100)), 0);
  return (
    <main>
      <PageHeader title="Money" lede="What came in, what went out and what is left. Commission lands when the client is paid, and backend can arrive months after the opening." />
      {query.notice ? <p className="mb-3 bg-wash px-3 py-2 text-sm">{query.notice}</p> : null}
      {query.error ? <p className="mb-3 bg-alert px-3 py-2 text-sm">{query.error}</p> : null}
      {warning ? <p className="mb-4 bg-alert px-3 py-2 text-sm">{warning}</p> : null}
      <nav aria-label="Period" className="mb-3 flex gap-2">
        {([["4w", "4 weeks"], ["year", "This year"], ["12m", "12 months"]] as const).map(([value, label]) => (
          <Link key={value} href={`/finance?range=${value}`} aria-current={range === value ? "page" : undefined} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${range === value ? "bg-brand text-white" : "border border-line bg-white text-muted"}`}>{label}</Link>
        ))}
      </nav>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Card><p className="text-sm text-muted">Money in</p><p className="font-black tracking-tight text-3xl tabular-nums">{money(pnl.totalIn)}</p><p className="text-xs text-muted">{rangeLabel}</p></Card>
        <Card><p className="text-sm text-muted">Money out</p><p className="font-black tracking-tight text-3xl tabular-nums">{money(pnl.totalOut)}</p><p className="text-xs text-muted">{rangeLabel}</p></Card>
        <Card className={pnl.profit >= 0 ? "!bg-[#def3e8]" : "!bg-alert"}><p className="text-sm text-muted">{pnl.profit >= 0 ? "Profit" : "Loss"}</p><p className={`font-black tracking-tight text-3xl tabular-nums ${pnl.profit >= 0 ? "text-good" : "text-accent"}`}>{pnl.profit >= 0 ? "+" : "-"}{money(Math.abs(pnl.profit))}</p><p className="text-xs text-muted">In minus out</p></Card>
        <Card><p className="text-sm text-muted">Cash now</p><p className="font-black tracking-tight text-3xl tabular-nums">{money(worth.cash)}</p><p className="text-xs text-muted">Net worth {money(worth.total)}</p></Card>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-[3fr_2fr]">
        <Card>
          <h2 className="font-black tracking-tight text-xl">Profit and loss</h2>
          <p className="text-sm text-muted">{rangeLabel}</p>
          <dl className="mt-3 text-sm">
            <div className="rounded-lg bg-wash px-3 py-1.5 font-bold">Money in</div>
            {pnl.income.length === 0 ? <p className="px-3 py-2 text-muted">Nothing came in over this period.</p> : null}
            {pnl.income.map((line) => (<div key={line.label} className="flex justify-between border-t border-line px-3 py-2"><dt>{line.label}</dt><dd className="tabular-nums">{money(line.amount)}</dd></div>))}
            <div className="flex justify-between border-t-2 border-ink px-3 py-2 font-black"><dt>Total money in</dt><dd className="tabular-nums">{money(pnl.totalIn)}</dd></div>
            <div className="mt-3 rounded-lg bg-wash px-3 py-1.5 font-bold">Money out</div>
            {pnl.costs.length === 0 ? <p className="px-3 py-2 text-muted">Nothing went out over this period.</p> : null}
            {pnl.costs.map((line) => (<div key={line.label} className="flex justify-between border-t border-line px-3 py-2"><dt>{line.label}</dt><dd className="tabular-nums">-{money(line.amount)}</dd></div>))}
            <div className="flex justify-between border-t-2 border-ink px-3 py-2 font-black"><dt>Total money out</dt><dd className="tabular-nums">-{money(pnl.totalOut)}</dd></div>
            <div className={`mt-3 flex justify-between rounded-lg px-3 py-2 text-base font-black ${pnl.profit >= 0 ? "bg-[#def3e8] text-good" : "bg-alert text-accent"}`}><dt>{pnl.profit >= 0 ? "Profit" : "Loss"}</dt><dd className="tabular-nums">{pnl.profit >= 0 ? "+" : "-"}{money(Math.abs(pnl.profit))}</dd></div>
          </dl>
        </Card>
        <div className="flex flex-col gap-4">
          <Card>
            <h2 className="font-black tracking-tight text-xl">In and out by month</h2>
            <div role="img" aria-label="Twelve four-week periods of money in and money out" className="mt-3 flex h-36 items-end gap-1.5 border-b border-line">
              {months.map((row, i) => (
                <div key={i} className="flex h-full flex-1 items-end justify-center gap-0.5">
                  <div className="w-2.5 rounded-t-sm bg-brand" style={{ height: `${Math.round((row.inn / peak) * 100)}%` }} />
                  <div className="w-2.5 rounded-t-sm bg-pop" style={{ height: `${Math.round((row.out / peak) * 100)}%` }} />
                </div>
              ))}
            </div>
            <p className="mt-2 text-sm text-muted"><span className="font-bold text-brand">■</span> In &nbsp; <span className="font-bold text-pop">■</span> Out · each pair is four weeks</p>
          </Card>
          <Card>
            <h2 className="font-black tracking-tight text-xl">Still to come in</h2>
            <p className="text-sm text-muted">{money(forecast)} owed to you, as commission and production profit.</p>
            <ul className="mt-2 text-sm">
              {pending.slice(0, 5).map((payout) => (
                <li key={payout.id} className="flex justify-between gap-3 border-t border-line py-2"><span className="truncate">{formatDate(payout.due)} · {payout.name}</span><span className="tabular-nums">{money(payout.kind === "profit" ? payout.amount : Math.round(payout.amount * payout.commissionRate / 100))}</span></li>
              ))}
              {pending.length === 0 ? <li className="py-2 text-muted">Nothing is waiting on a later week.</li> : null}
            </ul>
          </Card>
        </div>
      </div>
      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Card><p className="text-sm text-muted">Weekly staff and upkeep</p><p className="font-black tracking-tight text-2xl">{money(staffWeekly(state))}</p></Card>
        <Card><p className="text-sm text-muted">Executive bonus outlook</p><p className="font-black tracking-tight text-2xl">{money(projectedBonus(state, Math.max(0, yearNet(state, state.date.year))))}</p></Card>
        <Card><p className="text-sm text-muted">Paid executive bonuses</p><p className="font-black tracking-tight text-2xl">{money(state.ledger.filter((entry) => entry.label === "Executive profit bonus").reduce((sum, entry) => sum + entry.amount, 0))}</p></Card>
      </div>
      <h2 className="mb-3 mt-8 font-black tracking-tight text-2xl">Income, all time</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {SPLIT.map(([bucket, label]) => (
          <Card key={bucket}><p className="text-sm text-muted">{label}</p><p className="font-black tracking-tight text-2xl">{money(totals[bucket])}</p></Card>
        ))}
      </div>
      <Card className="mt-4">
        <h2 className="font-black tracking-tight text-xl">Over time</h2>
        <p className="text-sm text-muted">Each bar group is four in-game weeks of upfront, backend, bonuses, series, and production profit.</p>
        {timeline.length > 1 ? <Line values={timeline.map((row) => row.upfront + row.backend + row.bonus + row.series + row.production)} /> : <p className="mt-3 text-sm text-muted">The chart fills in once money moves across more than one month.</p>}
        {timeline.length > 0 ? <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead><tr className="text-muted"><th className="py-1">Period</th><th>Upfront</th><th>Backend</th><th>Bonus</th><th>Series</th><th>Production</th></tr></thead>
            <tbody>
              {timeline.map((row) => (
                <tr key={row.label} className="border-t border-line">
                  <td className="py-1">{row.label}</td>
                  <td>{money(row.upfront)}</td>
                  <td>{money(row.backend)}</td>
                  <td>{money(row.bonus)}</td>
                  <td>{money(row.series)}</td>
                  <td>{money(row.production)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div> : null}
      </Card>
      <ProfitTables state={state} />
      <h2 className="mb-3 mt-8 font-black tracking-tight text-2xl">Backend by client</h2>
      <p className="mb-3 text-sm text-muted">Your commission on each client&apos;s points and bonuses.</p>
      <ul className="space-y-2 text-sm">
        {book.slice(0, 20).map((row) => (
          <li key={`${row.projectId}-${row.personId}`} className="flex flex-wrap justify-between gap-x-4 gap-y-1 bg-white px-3 py-2">
            <span><Link href={`/projects/${row.projectId}`} className="font-semibold hover:text-accent">{row.title}</Link> · {row.name} · {backendLabel(row.style, row.points)}</span>
            <span className="text-muted">
              {row.opens ? `Opens ${formatDate(row.opens)}` : row.toCome > 0 ? `${money(row.paid)} paid · ${money(row.toCome)} to come, next ${formatDate(row.nextDue!)}` : row.paid > 0 ? `${money(row.paid)} paid in full` : "Earned nothing"}
            </span>
          </li>
        ))}
        {book.length === 0 ? <li className="text-muted">No clients have points on a film yet.</li> : null}
      </ul>
      <h2 className="mb-3 mt-8 font-black tracking-tight text-2xl">Coming in</h2>
      <p className="mb-3 text-sm text-muted">Forecast still to collect: {money(forecast)}. This is commission and production profit, not the actor gross.</p>
      <ul className="space-y-2 text-sm">
        {pending.slice(0, 12).map((payout) => (
          <li key={payout.id} className="flex justify-between gap-3 bg-white px-3 py-2">
            <span>{formatDate(payout.due)} · {payout.kind} · {payout.name}</span>
            <span>{money(payout.kind === "profit" ? payout.amount : Math.round(payout.amount * payout.commissionRate / 100))}</span>
          </li>
        ))}
        {pending.length === 0 ? <li className="text-muted">Nothing is waiting on a later week.</li> : null}
      </ul>
      <h2 className="mb-3 mt-8 font-black tracking-tight text-2xl">Loans</h2>
      <ul className="space-y-2 text-sm">
        {(state.loans ?? []).map((loan) => (
          <li key={loan.id} className="bg-white px-3 py-2">{loan.label} · balance {money(loan.balance)} · {Math.round(loan.annualRate * 100)}% a year{loan.emergency ? " · emergency terms" : ""}</li>
        ))}
        {(state.loans ?? []).length === 0 ? <li className="text-muted">No loans.</li> : null}
      </ul>
      <form action={emergencyLoanAction} className="mt-4">
        <button className={buttonClass("danger")}>Take an emergency loan at 28%</button>
      </form>
      <p className="mt-2 text-xs text-muted">Emergency money is expensive. Use it when payroll is about to outrun the account.</p>
      <h2 className="mb-3 mt-8 font-black tracking-tight text-2xl">Library</h2>
      <div className="space-y-2">
        {(state.productions ?? []).filter((row) => row.stage === "released" && !row.librarySold).map((row) => {
          const title = row.concepts[row.conceptIndex ?? 0]?.title ?? "Picture";
          return (
            <form key={row.id} action={libraryAction} className="flex items-center justify-between gap-3 bg-white px-3 py-2 text-sm">
              <input type="hidden" name="id" value={row.id} />
              <span>{title}</span>
              <button className={buttonClass("secondary")}>Sell library rights</button>
            </form>
          );
        })}
      </div>
      <p className="mt-6 text-sm"><Link href="/productions" className="text-accent hover:underline">Productions</Link></p>
    </main>
  );
}
