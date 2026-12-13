import { formatDate, type Forecast } from "@/engine";
import { money } from "@/lib/format";

/** The box office a package should do, and what it means for you. */
export function ForecastPanel({ forecast, partner }: { forecast: Forecast; partner: boolean }) {
  const cases = [["Bad run", forecast.low], ["Likely", forecast.likely], ["Great run", forecast.high]] as const;
  return (
    <section className="bg-brand text-white" aria-label="Box office forecast">
      <div className="flex flex-wrap items-end justify-between gap-3 p-4">
        <div>
          <h2 className="text-sm text-white/75">Forecast, opening {formatDate(forecast.release)}</h2>
          <p className="text-3xl font-black tabular-nums">{money(forecast.likely.gross)} <span className="text-lg">worldwide</span></p>
        </div>
        <p className="text-sm text-white/85">Costs {money(forecast.budget)} to make and {money(forecast.marketing)} to market{partner ? ", paid by the studio" : ""}.</p>
      </div>
      <dl className="grid gap-px border-t-4 border-pop bg-brand-dark sm:grid-cols-3">
        {cases.map(([name, row]) => (
          <div key={name} className="bg-brand px-4 py-3">
            <dt className="text-sm text-white/75">{name}: a {row.label}</dt>
            <dd className="font-black tabular-nums">{money(row.gross)} box office</dd>
            <dd className="text-sm tabular-nums text-white/85">{money(row.opening)} opening, critics {row.critic}</dd>
            {partner || forecast.upfront > 0 ? <dd className="mt-1 text-sm font-semibold tabular-nums">You {row.profit < 0 ? "lose" : "make"} {money(Math.abs(row.profit))}{partner ? "" : " paying cash"}</dd> : null}
          </div>
        ))}
      </dl>
      {!partner && forecast.breakEven > 0 ? (
        <p className="bg-brand-dark px-4 py-2 text-sm">It needs about <strong>{money(forecast.breakEven)}</strong> worldwide to pay back {money(forecast.budget + forecast.marketing)} of cost, because cinemas and the distributor keep roughly half of every ticket.{forecast.aftermarket > 0 ? ` Selling discs, streaming and TV after release could add up to ${money(forecast.aftermarket)} more.` : ""}</p>
      ) : null}
      {forecast.tips.length ? (
        <ul className="space-y-1 bg-brand-dark px-4 py-3 text-sm">
          {forecast.tips.map((tip) => <li key={tip}>{tip}</li>)}
        </ul>
      ) : null}
    </section>
  );
}
