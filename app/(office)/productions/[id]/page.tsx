"use client";

import Link from "next/link";
import { useState } from "react";
import { Wizard, type WizardStep } from "@/components/wizard";
import { notFound, redirect } from "next/navigation";
import { aftermarketAction, abandonAction, conceptAction, directorAction, distributeAction, fillCastAction, financeAction, marketingAction, releasePlanAction, removeCastAction, rewriteAction, sequelAction } from "@/lib/local/actions";
import { Card, PageHeader, buttonClass } from "@/components/ui";
import { ProductionPlanner } from "@/components/production-planner";
import { ForecastPanel } from "@/components/forecast-panel";
import { aftermarketRows, inputFor as aftermarketInputFor, weeksUntil, MAX_REWRITES, PUSH_SPEND, SLOTS, absWeek, canDirect, clashAt, directorRatings, clientFromCatalog, directorBusy, financeQuote, forecastFilm, formatDate, openRoles, livingCatalog, plannedRelease, previewCost, productionWindow, qualityWord, rewriteCost, sequelBlock, slotBoost, tierLabel, tierLock } from "@/engine";
import { foldName } from "@/engine/marquee";
import { money } from "@/lib/format";
import { useQuery, useRouteParams, useActive, useCatalog } from "@/lib/local/provider";

const PLANS = [
  { id: "partner", name: "Studio partnership", blurb: "The studio pays for the film and the marketing. You get a 5% producer fee now and 30% of the profit, and cannot lose money." },
  { id: "cash", name: "Your own cash", blurb: "You pay for everything and keep all the profit." },
  { id: "loan", name: "Bank loan", blurb: "The bank lends 65% of the budget at 9%. You keep all the profit and carry all the risk." },
  { id: "investors", name: "Investors", blurb: "They pay 60% of the budget, share the losses and take half the profit." },
  { id: "studio", name: "Studio deal", blurb: "The studio pays 70% of the budget, takes 40% of the profit and charges a higher distribution fee." },
] as const;

export default function ProductionDetailPage() {
  const { id } = useRouteParams<{ id: string }>();
  const query = useQuery() as { notice?: string; error?: string; find?: string; director?: string };
  const active = useActive();
  if (!active) redirect("/");
  const production = active.state.productions?.find((row) => row.id === id);
  if (!production) notFound();
  const project = production.projectId ? active.state.projects.find((row) => row.id === production.projectId) : undefined;
  const catalog = useCatalog();
  const [wizardOpen, setWizardOpen] = useState(true);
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
  const stable = active.state.clients
    .filter((client) => client.agency === "player" && client.contract && canDirect(client))
    .map((client) => ({ id: client.personId, name: client.name, ...directorRatings(client), clash: clashAt(directorBusy(active.state, client.personId, production), absWeek(window.shootStart), window.weeks) }));
  const directors = (findDirector ? ranked.filter((director) => foldName(director.name).includes(foldName(findDirector))) : ranked)
    .slice(0, 40)
    .map((director) => ({ ...director, clash: clashAt(directorBusy(active.state, director.id, production), absWeek(window.shootStart), window.weeks) }))
    .sort((a, b) => Number(Boolean(a.clash)) - Number(Boolean(b.clash)));
  const hasLead = production.cast.some((member) => member.role === "Lead" || member.role === "Co-lead");
  const steps = [
    { label: "Script", done: Boolean(concept), at: "#script" },
    { label: "Director", done: Boolean(production.directorId), at: "#director" },
    { label: "Cast", done: hasLead, at: "#package" },
    { label: "Release plan", done: Boolean(production.push || production.slot), at: "#release" },
    { label: "Greenlight", done: false, at: "#money" },
  ];
  const next = !production.directorId ? { text: "Attach a director.", at: "#director" } : !hasLead ? { text: "Cast your lead under Who is free.", at: "#cast" } : { text: "Check the forecast, set the release plan, then choose how to pay.", at: "#money" };
  const forecast = production.stage === "packaging" || (production.stage === "financed" && project && !project.ended) ? forecastFilm(active.state, production, "cash") : null;
  const shootStart = window.shootStart;
  const bigEnough = production.tier !== "micro-indie" && production.tier !== "indie";
  const earned = (production.settlement?.net ?? 0) + (production.merch ?? 0) + (production.aftermarket ?? []).reduce((sum, sale) => sum + sale.price - sale.cost, 0);
  const block = production.stage === "released" || production.stage === "financed" ? sequelBlock(active.state, production) : null;
  const choice = "w-full border-2 px-3 py-2 text-left text-sm";
    const conceptList = production.stage === "development" ? (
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
  ) : null;
        const forecastNode = forecast ? <ForecastPanel forecast={forecast} partner={production.plan === "partner"} /> : production.stage === "packaging" ? <p className="border-2 border-dashed border-line px-4 py-3 text-sm text-muted">A box office forecast appears here once there is a director and a lead.</p> : null;
        const scriptCard = production.stage === "packaging" && concept ? (
        <Card id="script" className="scroll-mt-4">
          <h2 className="font-black tracking-tight text-xl">Script</h2>
          <p className="mt-1 text-sm">{qualityWord(concept.scriptQuality)}, {concept.scriptQuality} out of 100.</p>
          {(production.rewrites ?? 0) < MAX_REWRITES ? (
            <form action={rewriteAction} className="mt-2">
              <input type="hidden" name="id" value={production.id} />
              <button className={buttonClass("secondary")}>Pay {money(rewriteCost(production.tier))} for a rewrite</button>
            </form>
          ) : <p className="mt-1 text-xs text-muted">Both rewrites are used.</p>}
        </Card>
      ) : null;
  const packageCard = (
      <Card id="package" className="scroll-mt-4">
        <h2 className="font-black tracking-tight text-xl">Cast and budget</h2>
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
  );
        const directorCard = production.stage === "packaging" ? (
        <Card id="director" className="scroll-mt-4">
          <h2 className="font-black tracking-tight text-xl">Director</h2>
          {directors.length || stable.length ? (
            <form action={directorAction} className="mt-3 flex flex-wrap gap-2">
              <input type="hidden" name="id" value={production.id} />
              <select name="directorId" aria-label="Director" defaultValue={production.directorId ?? ""} required className="min-w-0 max-w-full border border-line px-3 py-2 text-sm">
                    <option value="" disabled>Choose a director…</option>
                {stable.length ? (
                  <optgroup label="Your clients">
                    {stable.map((director) => (
                      <option key={director.id} value={director.id} disabled={Boolean(director.clash)}>{director.name}, acclaim {director.acclaim}, pull {director.pull}{director.clash ? ` (busy: ${director.clash})` : " (free)"}</option>
                    ))}
                  </optgroup>
                ) : null}
                <optgroup label="Hire a director">
                  {directors.filter((director) => !stable.some((row) => row.id === director.id)).map((director) => (
                    <option key={director.id} value={director.id} disabled={Boolean(director.clash)}>{director.name}{director.clash ? ` (busy: ${director.clash})` : " (free)"}</option>
                  ))}
                </optgroup>
              </select>
              <button className={buttonClass()}>Attach</button>
            </form>
          ) : <p className="mt-2 text-sm text-muted">No director by that name.</p>}
          <form className="mt-2 flex flex-wrap gap-2 text-sm" action={`/productions/${production.id}`}>
            <input name="director" defaultValue={findDirector} placeholder="Find a director by name" aria-label="Find a director by name" className="min-w-0 flex-1 border border-line px-3 py-2" />
            <button className={buttonClass("secondary")}>Search</button>
          </form>
        </Card>
      ) : null;
        const plannerNode = production.stage === "packaging" || (production.stage === "financed" && project && !project.ended) ? (
        <ProductionPlanner state={active.state} production={production} outsiders={outsiders} find={find} />
      ) : null;
        const releaseCard = production.stage === "packaging" ? (
        <Card id="release" className="scroll-mt-4">
          <h2 className="font-black tracking-tight text-xl">Release plan</h2>
          <h3 className="mt-3 text-sm font-semibold">When it opens</h3>
          <div className="mt-1 grid gap-2 sm:grid-cols-4">
            {SLOTS.map((slot) => {
              const date = plannedRelease({ ...production, slot: slot.id }, shootStart);
              const effect = Math.round((slotBoost(slot.id, production.genre, date) - 1) * 100);
              const on = (production.slot ?? "asap") === slot.id;
              return (
                <form key={slot.id} action={releasePlanAction}>
                  <input type="hidden" name="id" value={production.id} />
                  <input type="hidden" name="slot" value={slot.id} />
                  <button aria-pressed={on} className={`${choice} h-full ${on ? "border-brand bg-wash" : "border-line hover:border-brand"}`}>
                    <span className="block font-black">{slot.name}</span>
                    <span className="block text-muted">{formatDate(date)}</span>
                    <span className={`block ${effect > 0 ? "text-good" : effect < 0 ? "text-accent" : "text-muted"}`}>{effect ? `${effect > 0 ? "+" : ""}${effect}% opening` : "No change"}</span>
                  </button>
                </form>
              );
            })}
          </div>
          <h3 className="mt-4 text-sm font-semibold">Marketing</h3>
          <div className="mt-1 grid gap-2 sm:grid-cols-3">
            {([["lean", "Lean", "Saves money. Smaller opening."], ["standard", "Standard", "The usual campaign for a film this size."], ["event", "Event", "Everywhere at once. Bigger opening, but each dollar does less."]] as const).map(([id, name, blurb]) => {
              const on = (production.push ?? "standard") === id;
              const spend = financeQuote(active.state, { ...production, push: id }, "cash").marketing;
              return (
                <form key={id} action={releasePlanAction}>
                  <input type="hidden" name="id" value={production.id} />
                  <input type="hidden" name="push" value={id} />
                  <button aria-pressed={on} className={`${choice} h-full ${on ? "border-brand bg-wash" : "border-line hover:border-brand"}`}>
                    <span className="block font-black">{name}, {money(spend)}</span>
                    <span className="block text-muted">{blurb}</span>
                    <span className="sr-only">{Math.round(PUSH_SPEND[id] * 100)}% of the usual spend</span>
                  </button>
                </form>
              );
            })}
          </div>
        </Card>
      ) : null;
        const moneyCard = production.stage === "packaging" ? (
        <Card id="money" className="scroll-mt-4">
          <h2 className="font-black tracking-tight text-xl">Greenlight: who pays?</h2>
          {production.directorId && hasLead ? (
            <>
              <p className="mt-1 text-sm text-muted">What you pay today comes back out of the takings first. You have {money(active.state.agency.cash)}. Each option shows what you would make or lose.</p>
              <ul className="mt-3 grid gap-3 sm:grid-cols-2">
                {PLANS.filter((plan) => plan.id !== "partner" || bigEnough).map((plan) => {
                  const quote = financeQuote(active.state, production, plan.id);
                  const outlook = forecastFilm(active.state, production, plan.id)!;
                  return (
                    <li key={plan.id} className="flex flex-col border-2 border-line p-3 text-sm">
                      <h3 className="font-black">{plan.name}</h3>
                      <p className="mt-1 text-muted">{plan.blurb}</p>
                      <p className="mt-2">You pay now <strong>{money(quote.upfront)}</strong>{quote.producerFee ? `, and receive ${money(quote.producerFee)}` : ""}</p>
                      <dl className="mt-2 grid grid-cols-3 gap-px bg-line text-center">
                        {([["Bad run", outlook.low], ["Likely", outlook.likely], ["Great run", outlook.high]] as const).map(([name, row]) => (
                          <div key={name} className="bg-white py-1">
                            <dt className="text-xs text-muted">{name}</dt>
                            <dd className={`font-black tabular-nums ${row.profit < 0 ? "text-accent" : "text-good"}`}>{row.profit < 0 ? "-" : "+"}{money(Math.abs(row.profit))}</dd>
                          </div>
                        ))}
                      </dl>
                      <p className="mt-1 text-xs text-muted">Profit is on top of getting your {money(quote.upfront)} back, so a likely +{money(Math.max(0, outlook.likely.profit))} means your money back plus that much.</p>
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
      ) : null;

  const sellOn = production.stage === "released" && project && production.distribution !== "sale" && production.plan !== "partner" ? (() => {
    const rows = aftermarketRows(aftermarketInputFor(production, project));
    const done = production.aftermarket ?? [];
    const best = rows.reduce((sum, row) => sum + (done.some((sale) => sale.kind === row.kind) ? 0 : Math.max(...row.options.map((option) => option.price - option.cost))), 0);
    const total = done.reduce((sum, sale) => sum + sale.price - sale.cost, 0);
    return (
      <Card id="sell-on" className="scroll-mt-4">
        <h2 className="font-black tracking-tight text-xl">Sell it on</h2>
        <p className="mt-1 text-sm text-muted">The cinema run is not the end. Each market can be sold once, and the money is yours on top of the takings{(production.investorShare ?? 0) > 0 ? ", after your backers take their share" : ""}.{total ? ` Sold so far: ${money(total)} after costs.` : ""}{best > 0 ? ` Still on the table: up to ${money(best)}.` : ""}</p>
        <div className="mt-3 space-y-4">
          {rows.map((row) => {
            const sale = done.find((entry) => entry.kind === row.kind);
            const wait = weeksUntil(project, row.kind, active.state.date);
            return (
              <section key={row.kind} className="border-2 border-line p-3">
                <h3 className="font-black">{row.title}</h3>
                <p className="text-sm text-muted">{row.blurb}</p>
                {sale ? (
                  <p className="mt-2 text-sm font-semibold text-good">Sold: {sale.name}. You get {money(sale.price)}{sale.cost ? ` and paid ${money(sale.cost)} to make it` : ""}.</p>
                ) : wait > 0 ? (
                  <p className="mt-2 text-sm">Buyers open in {wait} week{wait === 1 ? "" : "s"}.</p>
                ) : (
                  <ul className="mt-2 grid gap-2 sm:grid-cols-3">
                    {row.options.map((option) => (
                      <li key={option.id} className="flex flex-col border border-line p-2 text-sm">
                        <span className="font-black">{option.name}</span>
                        <span className="text-muted">{option.blurb}</span>
                        <span className="mt-1 tabular-nums">You get <strong>{money(option.price)}</strong>{option.cost ? `, costs ${money(option.cost)} first` : ""}</span>
                        <form action={aftermarketAction} className="mt-auto pt-2">
                          <input type="hidden" name="id" value={production.id} />
                          <input type="hidden" name="kind" value={row.kind} />
                          <input type="hidden" name="option" value={option.id} />
                          <button className={buttonClass()}>Sign this</button>
                        </form>
                      </li>
                    ))}
                  </ul>
                )}
              </section>
            );
          })}
        </div>
      </Card>
    ) ;
  })() : production.stage === "released" && production.distribution === "sale" ? <p className="text-sm text-muted">You sold this film outright, so there are no disc or streaming rights left to sell.</p> : null;

  const moneyIn = production.stage === "released" && project && production.settlement ? (() => {
    const rows = (active.state.payouts ?? []).filter((row) => row.projectId === project.id && row.kind === "profit").sort((a, b) => absWeek(a.due) - absWeek(b.due));
    const received = rows.filter((row) => row.paid).reduce((sum, row) => sum + row.amount, 0);
    const coming = rows.filter((row) => !row.paid).reduce((sum, row) => sum + row.amount, 0);
    const putIn = production.settlement.spent;
    const costs = (production.aftermarket ?? []).reduce((sum, sale) => sum + sale.cost, 0);
    const profitNow = received - putIn - costs;
    const profitEnd = received + coming - putIn - costs;
    const line = "flex flex-wrap justify-between gap-2 border-b border-line py-1";
    return (
      <Card id="money-in">
        <h2 className="font-black tracking-tight text-xl">Money into your account</h2>
        <p className="mt-1 text-sm text-muted">What the film earns arrives in instalments. You get your own money back first, and anything above that is profit.</p>
        <dl className="mt-3 grid gap-px bg-line text-center sm:grid-cols-4">
          {([["You put in", putIn + costs, ""], ["Received so far", received, ""], ["Still to come", coming, ""], [profitEnd >= 0 ? "Profit when all is in" : "Loss when all is in", Math.abs(profitEnd), profitEnd >= 0 ? "text-good" : "text-accent"]] as const).map(([name, value, tone]) => (
            <div key={name} className="bg-white py-2"><dt className="text-xs text-muted">{name}</dt><dd className={`text-lg font-black tabular-nums ${tone}`}>{money(value)}</dd></div>
          ))}
        </dl>
        <p className="mt-2 text-sm">{profitNow >= 0 ? `You are ${money(profitNow)} in profit so far.` : `You are still ${money(-profitNow)} short of getting your money back.`}</p>
        <ul className="mt-3 text-sm">
          {rows.map((row) => (
            <li key={row.id} className={line}>
              <span>{formatDate(row.due)} · {row.label ?? "Takings from the cinema run and territory sales"}</span>
              <span className="tabular-nums">{money(row.amount)} <span className={row.paid ? "text-good" : "text-muted"}>{row.paid ? "in your account" : "to come"}</span></span>
            </li>
          ))}
        </ul>
      </Card>
    );
  })() : null;

  const wizardOn = wizardOpen && (production.stage === "development" || production.stage === "packaging");
  const wizardSteps: WizardStep[] = [
    { id: "script", label: "Script", done: Boolean(concept), node: production.stage === "development" ? <div className="space-y-3"><p className="text-sm">Three scripts came back. Pick one to develop. The hook stays hidden until a test screening.</p>{conceptList}</div> : <div className="space-y-3">{scriptCard}</div>, block: production.stage === "development" ? "Pick a script to go on." : undefined },
    { id: "director", label: "Director", done: Boolean(production.directorId), node: directorCard ?? <p className="text-sm text-muted">Pick a script first.</p>, block: production.stage === "development" ? "Pick a script first." : undefined },
    { id: "cast", label: "Cast", done: hasLead, node: production.stage === "development" ? <p className="text-sm text-muted">Pick a script first.</p> : <div className="space-y-4">{packageCard}{plannerNode}</div>, block: production.stage === "development" ? "Pick a script first." : undefined },
    { id: "release", label: "Release and marketing", done: Boolean(production.push || production.slot), node: releaseCard ?? <p className="text-sm text-muted">Pick a script first.</p> },
    { id: "pay", label: "Who pays and greenlight", done: false, block: !production.directorId ? "Step 2 is missing: choose a director and press Attach." : !hasLead ? "Step 3 is missing: cast a lead." : undefined, node: <div className="space-y-4">{forecastNode}{moneyCard}</div> },
  ];
  const resume = wizardSteps.find((row) => !row.done)?.id ?? "pay";
  if (wizardOn) {
    return (
      <main>
        <PageHeader title={concept?.title ?? "Development"} lede={`${production.genre} · ${tierLabel(production.tier)} · ${production.stage}.`} />
        <Wizard title={`Make your film: ${concept?.title ?? "new script"}`} steps={wizardSteps} storeKey={production.id} start={resume} onClose={() => setWizardOpen(false)} notice={query.notice} error={query.error} />
      </main>
    );
  }
  return (
    <main>
      <PageHeader title={concept?.title ?? "Development"} lede={`${production.genre} · ${tierLabel(production.tier)} · ${production.stage}. ${concept?.logline ?? "Pick a concept to lock the title."}`} />
      {query.notice ? <p className="mb-3 bg-wash px-3 py-2 text-sm">{query.notice}</p> : null}
      {production.stage === "development" || production.stage === "packaging" ? <div className="mb-4 flex flex-wrap items-center justify-between gap-2 border-2 border-brand bg-wash px-4 py-3 text-sm"><span>Setting this film up step by step is easier.</span><button type="button" className={buttonClass()} onClick={() => setWizardOpen(true)}>Open the step-by-step</button></div> : null}
      {query.error ? <p className="mb-3 bg-alert px-3 py-2 text-sm">{query.error}</p> : null}
      {!wizardOn ? conceptList : null}
      {production.stage === "packaging" || production.stage === "financed" || production.stage === "released" ? (
        <div className="space-y-4">
          {production.stage === "packaging" ? (
            <div>
              <ol className="flex flex-wrap gap-2 text-sm" aria-label="Steps to make this film">
                {steps.map((step, index) => (
                  <li key={step.label}><a href={step.at} className={`block border-2 px-3 py-1 ${step.done ? "border-brand bg-wash font-semibold" : "border-line text-muted"}`}>{index + 1}. {step.label}{step.done ? " ✓" : ""}</a></li>
                ))}
              </ol>
              <p className="mt-3 bg-alert px-3 py-2 text-sm"><strong>Next:</strong> <a href={next.at} className="underline">{next.text}</a></p>
            </div>
          ) : null}
          {forecastNode}
          {scriptCard}
          {production.stage === "released" && production.settlement ? (
            <Card>
              <h2 className="font-black tracking-tight text-3xl">{earned >= 0 ? "Made" : "Lost"} {money(Math.abs(earned))}</h2>
              <p className="mt-1 text-sm">You put in {money(production.settlement.spent)}. {money(production.settlement.back)} comes back to you{production.distribution === "sale" ? "" : " over about seven months"}.{production.settlement.loanLeft ? ` ${money(production.settlement.loanLeft)} of the loan is still owed.` : ""}{production.merch ? ` Merchandise adds ${money(production.merch)} over the next year.` : ""}</p>
              {block ? <p className="mt-2 text-sm text-muted">{block}</p> : (
                <form action={sequelAction} className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                  <input type="hidden" name="id" value={production.id} />
                  <select name="tier" aria-label="Sequel budget" defaultValue={production.tier} className="border border-line bg-white px-2 py-2">
                    {(["micro-indie", "indie", "mid", "studio", "tentpole"] as const).filter((tier) => tier === production.tier || !tierLock(active.state, tier)).map((tier) => <option key={tier} value={tier}>{tierLabel(tier)} budget</option>)}
                  </select>
                  <button className={buttonClass()}>Make a sequel</button>
                </form>
              )}
            </Card>
          ) : null}
          {production.stage === "financed" ? (
            <Card>
              <h2 className="font-black tracking-tight text-2xl">Plan the sequel now</h2>
              <p className="mt-1 text-sm text-muted">Do not wait for this one to come out. The next film is set up with the same people, shoots after this one wraps, and never opens before it.</p>
              {block ? <p className="mt-2 text-sm text-muted">{block}</p> : (
                <form action={sequelAction} className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                  <input type="hidden" name="id" value={production.id} />
                  <select name="tier" aria-label="Sequel budget" defaultValue={production.tier} className="border border-line bg-white px-2 py-2">
                    {(["micro-indie", "indie", "mid", "studio", "tentpole"] as const).filter((tier) => tier === production.tier || !tierLock(active.state, tier)).map((tier) => <option key={tier} value={tier}>{tierLabel(tier)} budget</option>)}
                  </select>
                  <button className={buttonClass()}>Plan the sequel</button>
                </form>
              )}
            </Card>
          ) : null}
          {moneyIn}
          {sellOn}
          {packageCard}
          {directorCard}
          {plannerNode}
          {releaseCard}
          {moneyCard}
          {production.stage === "financed" && project && !project.ended ? (
            <Card>
              <h2 className="font-black tracking-tight text-xl">While it is being made</h2>
              {production.plan === "partner" ? <p className="mt-2 text-sm">The studio is releasing it and paying for the marketing.</p> : <p className="mt-2 text-sm">Selling gets {money(production.salePrice)} for certain, and your marketing money back. A cinema release keeps the takings and pays a {Math.round(production.distributorFee * 100)}% distributor fee. Current plan: {production.distribution}.</p>}
              {production.events.length > 0 ? (
                <ul className="mt-3 space-y-1 text-sm">
                  {production.events.map((event, index) => <li key={index}>{formatDate(event.date)} · {event.title}. {event.body}</li>)}
                </ul>
              ) : <p className="mt-2 text-sm text-muted">No production events yet. Delays, overruns, injuries, and test screenings show up during the shoot.</p>}
              {production.plan === "partner" ? null : <><div className="mt-3 flex flex-wrap gap-2">
                <form action={distributeAction}><input type="hidden" name="id" value={production.id} /><input type="hidden" name="mode" value="sale" /><button className={buttonClass("secondary")}>Sell it</button></form>
                <form action={distributeAction}><input type="hidden" name="id" value={production.id} /><input type="hidden" name="mode" value="theatrical" /><button className={buttonClass()}>Release theatrically</button></form>
              </div>
              <form action={marketingAction} className="mt-4 flex flex-wrap items-end gap-2 text-sm">
                <input type="hidden" name="id" value={production.id} />
                <label>Marketing spend
                  <input name="amount" type="number" min={0} step={1000} defaultValue={production.marketing} className="mt-1 block w-40 border border-line px-2 py-1" />
                </label>
                <button className={buttonClass("secondary")}>Set marketing</button>
              </form></>}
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
