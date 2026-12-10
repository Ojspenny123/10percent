import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { abandonAction, conceptAction, directorAction, distributeAction, fillCastAction, financeAction, marketingAction, removeCastAction } from "@/lib/actions";
import { Card, PageHeader, buttonClass } from "@/components/ui";
import { ProductionPlanner } from "@/components/production-planner";
import { absWeek, clashAt, clientFromCatalog, directorBusy, financeQuote, formatDate, openRoles, livingCatalog, previewCost, productionWindow, tierLabel } from "@/engine";
import { foldName } from "@/engine/marquee";
import { loadCatalog } from "@/lib/catalog";
import { money } from "@/lib/format";
import { readSlot } from "@/lib/game";

export const dynamic = "force-dynamic";

const PLANS = [
  { id: "cash", name: "Your own cash", blurb: "You pay for everything and keep all the profit." },
  { id: "loan", name: "Bank loan", blurb: "The bank lends 65% of the budget at 9%. You keep all the profit and carry all the risk." },
  { id: "investors", name: "Investors", blurb: "They pay 60% of the budget, share the losses and take half the profit." },
  { id: "studio", name: "Studio deal", blurb: "The studio pays 70% of the budget, takes 40% of the profit and charges a higher distribution fee." },
] as const;

export default async function ProductionDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string; error?: string; find?: string; director?: string }> }) {
  const { id } = await params;
  const query = await searchParams;
  const active = await readSlot();
  if (!active) redirect("/");
  const production = active.state.productions?.find((row) => row.id === id);
  if (!production) notFound();
  const project = production.projectId ? active.state.projects.find((row) => row.id === production.projectId) : undefined;
  const catalog = await loadCatalog();
  const concept = production.conceptIndex == null ? undefined : production.concepts[production.conceptIndex];
  const cost = previewCost(production);
  const find = (query.find ?? "").trim();
  const taken = new Set(active.state.clients.filter((client) => client.agency === "player").map((client) => client.personId));
  const onPicture = new Set(production.cast.map((member) => member.personId));
  const open = livingCatalog(active.state, catalog).actors.filter((actor) => !taken.has(actor.id));
  const matches = find ? open.filter((actor) => foldName(actor.name).includes(foldName(find))).slice(0, 8) : [...open].sort((a, b) => b.popularity - a.popularity).slice(0, 6);
  const outsiders = [...new Map([...open.filter((actor) => onPicture.has(actor.id)), ...matches].map((actor) => [actor.id, actor])).values()].map((actor) => ({
    personId: actor.id,
    name: actor.name,
    yours: false,
    client: active.state.clients.find((client) => client.personId === actor.id) ?? clientFromCatalog(actor, "unsigned", active.state.date, null),
  }));
  const findDirector = (query.director ?? "").trim();
  const window = productionWindow(active.state, production);
  const ranked = [...catalog.directors].sort((a, b) => b.popularity - a.popularity);
  const directors = (findDirector ? ranked.filter((director) => foldName(director.name).includes(foldName(findDirector))) : ranked)
    .slice(0, 40)
    .map((director) => ({ ...director, clash: clashAt(directorBusy(active.state, director.id, production), absWeek(window.shootStart), window.weeks) }))
    .sort((a, b) => Number(Boolean(a.clash)) - Number(Boolean(b.clash)));
  const hasLead = production.cast.some((member) => member.role === "Lead" || member.role === "Co-lead");
  const steps = [
    { label: "Director", done: Boolean(production.directorId) },
    { label: "Lead", done: hasLead },
    { label: "Rest of cast", done: production.cast.some((member) => member.role === "Supporting") },
    { label: "Finance", done: false },
  ];
  return (
    <main>
      <PageHeader title={concept?.title ?? "Development"} lede={`${production.genre} · ${tierLabel(production.tier)} · ${production.stage}. ${concept?.logline ?? "Pick a concept to lock the title."}`} />
      {query.notice ? <p className="mb-3 bg-wash px-3 py-2 text-sm">{query.notice}</p> : null}
      {query.error ? <p className="mb-3 bg-alert px-3 py-2 text-sm">{query.error}</p> : null}
      {production.stage === "development" ? (
        <div className="space-y-3">
          {production.concepts.map((option, index) => (
            <Card key={option.title}>
              <h2 className="font-black tracking-tight text-2xl">{option.title}</h2>
              <p className="mt-1 text-sm">{option.logline}</p>
              <p className="mt-2 text-sm text-muted">Script reads {option.scriptQuality}. The hook stays in the file until a screening.</p>
              <form action={conceptAction} className="mt-3">
                <input type="hidden" name="id" value={production.id} />
                <input type="hidden" name="index" value={index} />
                <button className={buttonClass()}>Develop this</button>
              </form>
            </Card>
          ))}
          <form action={abandonAction}><input type="hidden" name="id" value={production.id} /><button className={buttonClass("secondary")}>Shelve it</button></form>
        </div>
      ) : null}
      {production.stage === "packaging" || production.stage === "financed" || production.stage === "released" ? (
        <div className="space-y-4">
          {production.stage === "packaging" ? (
            <ol className="flex flex-wrap gap-2 text-sm" aria-label="Steps to make this film">
              {steps.map((step, index) => (
                <li key={step.label} className={`border-2 px-3 py-1 ${step.done ? "border-brand bg-wash font-semibold" : "border-line text-muted"}`}>{index + 1}. {step.label}{step.done ? " ✓" : ""}</li>
              ))}
            </ol>
          ) : null}
          {production.stage === "released" && production.settlement ? (
            <Card>
              <h2 className="font-black tracking-tight text-xl">{production.settlement.net >= 0 ? "Made" : "Lost"} {money(Math.abs(production.settlement.net))}</h2>
              <p className="mt-1 text-sm">You put in {money(production.settlement.spent)}. {money(production.settlement.back)} comes back to you{production.distribution === "sale" ? "" : " over about seven months"}.{production.settlement.loanLeft ? ` ${money(production.settlement.loanLeft)} of the loan is still owed.` : ""}</p>
            </Card>
          ) : null}
          <Card>
            <h2 className="font-black tracking-tight text-xl">Package</h2>
            <p className="mt-2 text-sm">Director {production.directorName || "not attached"}{production.directorFee ? ` · ${money(production.directorFee)}` : ""}</p>
            <ul className="mt-2 space-y-1 text-sm">
              {production.cast.map((member) => (
                <li key={member.personId} className="flex flex-wrap items-center justify-between gap-2 border-b border-line py-1">
                  <span>{member.name} · {member.role} · {money(member.fee)}{member.isPlayerClient ? " · your client" : ""}</span>
                  {production.stage === "packaging" ? (
                    <form action={removeCastAction}>
                      <input type="hidden" name="id" value={production.id} />
                      <input type="hidden" name="personId" value={member.personId} />
                      <button className="text-xs font-semibold text-accent hover:underline">Remove</button>
                    </form>
                  ) : null}
                </li>
              ))}
            </ul>
            {production.stage === "packaging" ? (
              hasLead ? (
                openRoles(production).length === 0 ? null : <form action={fillCastAction} className="mt-3">
                  <input type="hidden" name="id" value={production.id} />
                  <button className={buttonClass()}>Fill the rest of the cast</button>
                  <p className="mt-1 text-xs text-muted">Picks people who are free for your dates, at market fees that fit the budget. Your clients go first. You can remove anyone.</p>
                </form>
              ) : (
                <p className="mt-3 bg-wash px-3 py-2 text-sm">Pick your lead under <a href="#cast" className="font-semibold text-accent underline">Who is free</a>, then the rest of the cast can be filled for you.</p>
              )
            ) : null}
            <dl className="mt-4 grid grid-cols-2 gap-2 text-sm">
              <div><dt className="text-muted">Cast</dt><dd>{money(cost.cast)}</dd></div>
              <div><dt className="text-muted">Director</dt><dd>{money(cost.director)}</dd></div>
              <div><dt className="text-muted">Crew</dt><dd>{money(cost.crew)}</dd></div>
              <div><dt className="text-muted">Production</dt><dd>{money(cost.production)}</dd></div>
              <div><dt className="text-muted">Marketing</dt><dd>{money(cost.marketing)}</dd></div>
              <div><dt className="text-muted">Contingency</dt><dd>{money(cost.contingency)}</dd></div>
              <div className="col-span-2"><dt className="text-muted">All-in</dt><dd className="font-medium">{money(cost.total)}{cost.inflated ? " · cast pushed the tier up" : ""}</dd></div>
            </dl>
            {project ? <p className="mt-3 text-sm"><Link href={`/projects/${project.id}`} className="text-accent hover:underline">Project file</Link> · shoots {formatDate(project.shootStart)} · opens {formatDate(project.release)}</p> : null}
          </Card>
          {production.stage === "packaging" ? (
            <Card>
              <h2 className="font-black tracking-tight text-xl">Director</h2>
              {directors.length ? (
                <form action={directorAction} className="mt-3 flex flex-wrap gap-2">
                  <input type="hidden" name="id" value={production.id} />
                  <select name="directorId" aria-label="Director" defaultValue={production.directorId ?? undefined} className="min-w-0 max-w-full border border-line px-3 py-2 text-sm">
                    {directors.map((director) => (
                      <option key={director.id} value={director.id} disabled={Boolean(director.clash)}>{director.name}{director.clash ? ` (busy: ${director.clash})` : " (free)"}</option>
                    ))}
                  </select>
                  <button className={buttonClass()}>Attach</button>
                </form>
              ) : <p className="mt-2 text-sm text-muted">No director by that name.</p>}
              <form className="mt-2 flex flex-wrap gap-2 text-sm" action={`/productions/${production.id}`}>
                <input name="director" defaultValue={findDirector} placeholder="Find a director by name" aria-label="Find a director by name" className="min-w-0 flex-1 border border-line px-3 py-2" />
                <button className={buttonClass("secondary")}>Search</button>
              </form>
            </Card>
          ) : null}
          {production.stage === "packaging" || (production.stage === "financed" && project && !project.ended) ? (
            <ProductionPlanner state={active.state} production={production} outsiders={outsiders} find={find} />
          ) : null}
          {production.stage === "packaging" ? (
            <Card>
              <h2 className="font-black tracking-tight text-xl">Finance</h2>
              {production.directorId && hasLead ? (
                <>
                  <p className="mt-1 text-sm text-muted">What you pay today comes back out of the takings first. You have {money(active.state.agency.cash)}.</p>
                  <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                    {PLANS.map((plan) => {
                      const quote = financeQuote(active.state, production, plan.id);
                      return (
                        <li key={plan.id} className="flex flex-col border-2 border-line p-3 text-sm">
                          <h3 className="font-black">{plan.name}</h3>
                          <p className="mt-1 text-muted">{plan.blurb}</p>
                          <p className="mt-2">You pay now <strong>{money(quote.upfront)}</strong></p>
                          <form action={financeAction} className="mt-auto pt-3">
                            <input type="hidden" name="id" value={production.id} />
                            <input type="hidden" name="plan" value={plan.id} />
                            <button disabled={!quote.affordable} className={`${buttonClass()} disabled:cursor-not-allowed disabled:opacity-40`}>Make the film this way</button>
                          </form>
                          {quote.affordable ? null : <p className="mt-1 text-xs text-accent">You need {money(quote.needed)} in cash, which includes rent for the shoot.</p>}
                        </li>
                      );
                    })}
                  </ul>
                </>
              ) : <p className="mt-2 text-sm text-muted">Attach a director and a lead to see what each way of paying costs.</p>}
              <form action={abandonAction} className="mt-4">
                <input type="hidden" name="id" value={production.id} />
                <button className={buttonClass("secondary")}>Shelve this film</button>
              </form>
            </Card>
          ) : null}
          {production.stage === "financed" && project && !project.ended ? (
            <Card>
              <h2 className="font-black tracking-tight text-xl">Distribute</h2>
              <p className="mt-2 text-sm">Selling gets {money(production.salePrice)} for certain, and your marketing money back. A cinema release keeps the takings and pays a {Math.round(production.distributorFee * 100)}% distributor fee. Current plan: {production.distribution}.</p>
              {production.events.length > 0 ? (
                <ul className="mt-3 space-y-1 text-sm">
                  {production.events.map((event, index) => <li key={index}>{formatDate(event.date)} · {event.title}. {event.body}</li>)}
                </ul>
              ) : <p className="mt-2 text-sm text-muted">No production events yet. Delays, overruns, injuries, and test screenings show up during the shoot.</p>}
              <div className="mt-3 flex flex-wrap gap-2">
                <form action={distributeAction}><input type="hidden" name="id" value={production.id} /><input type="hidden" name="mode" value="sale" /><button className={buttonClass("secondary")}>Sell it</button></form>
                <form action={distributeAction}><input type="hidden" name="id" value={production.id} /><input type="hidden" name="mode" value="theatrical" /><button className={buttonClass()}>Release theatrically</button></form>
              </div>
              <form action={marketingAction} className="mt-4 flex flex-wrap items-end gap-2 text-sm">
                <input type="hidden" name="id" value={production.id} />
                <label>Marketing spend
                  <input name="amount" type="number" min={0} step={1000} defaultValue={production.marketing} className="mt-1 block w-40 border border-line px-2 py-1" />
                </label>
                <button className={buttonClass("secondary")}>Set marketing</button>
              </form>
            </Card>
          ) : null}
          {production.waterfall ? (
            <Card>
              <h2 className="font-black tracking-tight text-xl">Where the money went{production.sleeper ? " · sleeper hit" : ""}</h2>
              {production.hookRevealed && concept ? <p className="mt-2 text-sm text-muted">Hook {concept.hook}. Script {concept.scriptQuality}.</p> : null}
              <ul className="mt-3 space-y-2 text-sm">
                {production.waterfall.lines.map((line) => (
                  <li key={line.label} className="flex flex-wrap justify-between gap-3 border-b border-line pb-2">
                    <span>{line.label}<span className="mt-1 block text-xs text-muted">{line.note}</span></span>
                    <span>{money(line.amount)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : null}
        </div>
      ) : null}
      {production.stage === "abandoned" ? <p className="text-sm text-muted">Shelved. The development fee is gone.</p> : null}
    </main>
  );
}
