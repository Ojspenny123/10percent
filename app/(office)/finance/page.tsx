"use client";

import Link from "next/link";
import { redirect } from "next/navigation";
import { emergencyLoanAction, libraryAction } from "@/lib/local/actions";
import { ProfitTables } from "@/components/profit";
import { Panel, PageHeader, Pill, buttonClass } from "@/components/ui";
import { cashRunway, cashWarning, cmpDate, formatDate, netWorth, projectedBonus, staffWeekly, yearNet } from "@/engine";
import { backendBook } from "@/lib/backend-money";
import { backendLabel, money } from "@/lib/format";
import { useQuery, useActive } from "@/lib/local/provider";
import { monthly, profitAndLoss, type Range } from "@/lib/pnl";

export default function FinancePage() {
  const query = useQuery() as { notice?: string; error?: string; range?: string };
  const active = useActive();
  if (!active) redirect("/");
  const { state } = active;
  const worth = netWorth(state);
  const warning = cashWarning(state);
    const range: Range = query.range === "year" || query.range === "12m" ? query.range : "4w";
  const pnl = profitAndLoss(state, range);
  const months = monthly(state);
  const peak = Math.max(1, ...months.flatMap((row) => [row.inn, row.out]));
  const rangeLabel = range === "4w" ? "Last 4 weeks" : range === "year" ? "This year" : "Last 12 months";
  const book = backendBook(state);
  const pending = (state.payouts ?? []).filter((payout) => !payout.paid);
  const forecast = pending.reduce((sum, payout) => sum + (payout.kind === "profit" ? payout.amount : Math.round(payout.amount * payout.commissionRate / 100)), 0);
  const owned = (state.productions ?? [])
    .filter((row) => row.stage === "released" && row.projectId && row.settlement)
    .map((row) => {
      const rows = (state.payouts ?? []).filter((payout) => payout.projectId === row.projectId && payout.kind === "profit");
      const got = rows.filter((payout) => payout.paid).reduce((sum, payout) => sum + payout.amount, 0);
      const coming = rows.filter((payout) => !payout.paid).reduce((sum, payout) => sum + payout.amount, 0);
      const next = rows.filter((payout) => !payout.paid).sort((x, y) => cmpDate(x.due, y.due))[0];
      return { id: row.id, title: row.concepts[row.conceptIndex ?? 0]?.title ?? "Picture", spent: row.settlement!.spent, got, coming, next: next?.due, profit: row.settlement!.net + (row.merch ?? 0) };
    });
  const bar = (amount: number, total: number, colour: string) => (
    <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-wash"><div className={`h-full rounded-full ${colour}`} style={{ width: `${total > 0 ? Math.max(2, Math.round((amount / total) * 100)) : 0}%` }} /></div>
  );
  return (
    <main>
      <PageHeader title="Money" lede="What came in, where it came from, and what went out." />
      {query.notice ? <p className="mb-3 rounded-[10px] bg-wash px-3 py-2 text-sm">{query.notice}</p> : null}
      {query.error ? <p className="mb-3 rounded-[10px] bg-alert px-3 py-2 text-sm">{query.error}</p> : null}
      {warning ? <p className="mb-4 rounded-[10px] bg-alert px-3 py-2 text-sm">{warning}</p> : null}
      <nav aria-label="Period" className="mb-3 flex gap-2">
        {([["4w", "4 weeks"], ["year", "This year"], ["12m", "12 months"]] as const).map(([value, label]) => (
          <Link key={value} href={`/finance?range=${value}`} aria-current={range === value ? "page" : undefined} className={`rounded-full px-3.5 py-1.5 text-sm font-semibold ${range === value ? "bg-brand text-white" : "border border-line bg-white text-muted"}`}>{label}</Link>
        ))}
      </nav>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-[14px] border border-line bg-white p-4"><p className="text-sm text-muted">Cash in the bank</p><p className="text-3xl font-bold tabular-nums text-ink">{money(worth.cash)}</p><p className="text-xs text-muted">Net worth {money(worth.total)}</p></div>
        <div className="rounded-[14px] border border-line bg-white p-4"><p className="text-sm text-muted">Money in</p><p className="text-3xl font-bold tabular-nums text-good">{money(pnl.totalIn)}</p><p className="text-xs text-muted">{rangeLabel}</p></div>
        <div className="rounded-[14px] border border-line bg-white p-4"><p className="text-sm text-muted">Money out</p><p className="text-3xl font-bold tabular-nums text-accent">-{money(pnl.totalOut)}</p><p className="text-xs text-muted">{rangeLabel}</p></div>
        <div className={`rounded-[14px] border p-4 ${pnl.profit >= 0 ? "border-[#bfe5cf] bg-[#def3e8]" : "border-[#f3c4d3] bg-[#fde8ef]"}`}><p className="text-sm text-muted">{pnl.profit >= 0 ? "Left over" : "Short by"}</p><p className={`text-3xl font-bold tabular-nums ${pnl.profit >= 0 ? "text-good" : "text-accent"}`}>{money(Math.abs(pnl.profit))}</p><p className="text-xs text-muted">In minus out</p></div>
      </div>
      <div className="mt-4 grid gap-4 lg:grid-cols-2">
        <Panel title="Money in: where it came from" aside={<Pill tone="good">{money(pnl.totalIn)}</Pill>}>
          <ul className="text-sm">
            {pnl.income.length === 0 ? <li className="py-2 text-muted">Nothing came in over this period.</li> : null}
            {pnl.income.map((line) => (<li key={line.label} className="border-t border-line py-2 first:border-t-0"><div className="flex justify-between gap-3"><span>{line.label}</span><span className="font-semibold tabular-nums">{money(line.amount)}</span></div>{bar(line.amount, pnl.totalIn, "bg-good")}</li>))}
          </ul>
        </Panel>
        <Panel title="Money out: where it went" aside={<Pill tone="bad">-{money(pnl.totalOut)}</Pill>}>
          <ul className="text-sm">
            {pnl.costs.length === 0 ? <li className="py-2 text-muted">Nothing went out over this period.</li> : null}
            {pnl.costs.map((line) => (<li key={line.label} className="border-t border-line py-2 first:border-t-0"><div className="flex justify-between gap-3"><span>{line.label}</span><span className="font-semibold tabular-nums">-{money(line.amount)}</span></div>{bar(line.amount, pnl.totalOut, "bg-accent")}</li>))}
          </ul>
        </Panel>
      </div>
      {owned.length > 0 ? (
        <Panel className="mt-4" title="Your own films" aside={<span className="text-sm text-muted">What you put in, what has come back, what is still due</span>}>
          <ul className="text-sm">
            {owned.map((film) => (
              <li key={film.id} className="grid gap-x-4 gap-y-1 border-t border-line py-3 first:border-t-0 sm:grid-cols-[1.4fr_repeat(4,1fr)]">
                <Link href={`/productions/${film.id}`} className="font-semibold hover:text-accent">{film.title}</Link>
                <span><span className="block text-xs text-muted">You put in</span>-{money(film.spent)}</span>
                <span><span className="block text-xs text-muted">Back so far</span>{money(film.got)}</span>
                <span><span className="block text-xs text-muted">Still due{film.next ? `, next ${formatDate(film.next)}` : ""}</span>{money(film.coming)}</span>
                <span><span className="block text-xs text-muted">Profit when all paid</span><span className={film.profit >= 0 ? "font-semibold text-good" : "font-semibold text-accent"}>{film.profit >= 0 ? "+" : "-"}{money(Math.abs(film.profit))}</span></span>
              </li>
            ))}
          </ul>
        </Panel>
      ) : null}
      {(() => {
        const runway = cashRunway(state);
        return (
          <Panel className="mt-4" title="Cash runway" aside={<Pill tone={runway.weeks != null && runway.weeks < 8 ? "bad" : runway.weeks != null && runway.weeks < 20 ? "warn" : "good"}>{runway.weeks == null ? "No regular costs" : `${runway.weeks} weeks`}</Pill>}>
            <p className="text-sm">Fixed costs are {money(runway.monthly)} every four weeks. {money(runway.scheduledIn)} is scheduled to come in.</p>
            <p className="mt-1 text-xs text-muted">{runway.assumptions}</p>
          </Panel>
        );
      })()}
      <Panel className="mt-4" title="Still to come in" aside={<Pill tone="teal">{money(forecast)}</Pill>}>
        <p className="mb-2 text-sm text-muted">Money owed to you: your commission on client pay, and takings from your own films.</p>
        <ul className="text-sm">
          {pending.slice(0, 12).map((payout) => (
            <li key={payout.id} className="flex justify-between gap-3 border-t border-line py-2 first:border-t-0"><span className="truncate">{formatDate(payout.due)} · {payout.kind === "profit" ? `${payout.label ?? "Own film takings"} · ${state.projects.find((row) => row.id === payout.projectId)?.title ?? "film"}` : `${payout.kind === "bonus" ? "Bonus" : "Backend"} commission · ${payout.name}`}</span><span className="tabular-nums">{money(payout.kind === "profit" ? payout.amount : Math.round(payout.amount * payout.commissionRate / 100))}</span></li>
          ))}
          {pending.length === 0 ? <li className="py-2 text-muted">Nothing is waiting on a later week.</li> : null}
        </ul>
      </Panel>
      <Panel className="mt-4" title="Last 12 four-week periods">
        <div role="img" aria-label="Money in and money out by four-week period" className="flex h-32 items-end gap-1.5 border-b border-line">
          {months.map((row, i) => (
            <div key={i} className="flex h-full flex-1 items-end justify-center gap-0.5">
              <div className="w-2.5 rounded-t-sm bg-good" style={{ height: `${Math.round((row.inn / peak) * 100)}%` }} />
              <div className="w-2.5 rounded-t-sm bg-accent" style={{ height: `${Math.round((row.out / peak) * 100)}%` }} />
            </div>
          ))}
        </div>
        <p className="mt-2 text-sm text-muted"><span className="font-bold text-good">■</span> In &nbsp; <span className="font-bold text-accent">■</span> Out</p>
      </Panel>
      <p className="mt-4 text-sm text-muted">Weekly staff and upkeep: {money(staffWeekly(state))}. Executive bonus outlook this year: {money(projectedBonus(state, Math.max(0, yearNet(state, state.date.year))))}.</p>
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
