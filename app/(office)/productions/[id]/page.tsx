import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { abandonAction, conceptAction, directorAction, distributeAction, financeAction, marketingAction } from "@/lib/actions";
import { Card, PageHeader, buttonClass } from "@/components/ui";
import { ProductionPlanner } from "@/components/production-planner";
import { absWeek, clashAt, clientFromCatalog, directorBusy, formatDate, livingCatalog, previewCost, productionWindow, tierLabel } from "@/engine";
import { foldName } from "@/engine/marquee";
import { loadCatalog } from "@/lib/catalog";
import { money } from "@/lib/format";
import { readSlot } from "@/lib/game";

export const dynamic = "force-dynamic";

export default async function ProductionDetailPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ notice?: string; error?: string; find?: string }> }) {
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
  const directors = [...catalog.directors].sort((a, b) => b.popularity - a.popularity).slice(0, 24);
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
          <Card>
            <h2 className="font-black tracking-tight text-xl">Package</h2>
            <p className="mt-2 text-sm">Director {production.directorName || "not attached"}{production.directorFee ? ` · ${money(production.directorFee)}` : ""}</p>
            <ul className="mt-2 space-y-1 text-sm">
              {production.cast.map((member) => (
                <li key={member.personId}>{member.name} · {member.role} · {money(member.fee)}{member.isPlayerClient ? " · your client" : ""}</li>
              ))}
            </ul>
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
              <form action={directorAction} className="mt-3 flex flex-wrap gap-2">
                <input type="hidden" name="id" value={production.id} />
                <select name="directorId" className="border border-line px-3 py-2 text-sm">
                  {directors.map((director) => {
                    const window = productionWindow(active.state, production);
                    const clash = clashAt(directorBusy(active.state, director.id, production), absWeek(window.shootStart), window.weeks);
                    return <option key={director.id} value={director.id}>{director.name}{clash ? ` (busy: ${clash})` : " (free)"}</option>;
                  })}
                </select>
                <button className={buttonClass()}>Attach</button>
              </form>
            </Card>
          ) : null}
          {production.stage === "packaging" || (production.stage === "financed" && project && !project.ended) ? (
            <ProductionPlanner state={active.state} production={production} outsiders={outsiders} find={find} />
          ) : null}
          {production.stage === "packaging" ? (
            <Card>
              <h2 className="font-black tracking-tight text-xl">Finance</h2>
              <p className="mt-2 text-sm text-muted">Cash pays the whole negative cost. A loan covers 65% at 9%. Investors cover 60% and take half the profit. A studio pre-sale covers 70%, takes 40% of profit, and raises the distributor fee. Marketing is cash on top. Rent for the shoot has to stay covered.</p>
              <div className="mt-3 flex flex-wrap gap-2">
                {(["cash", "loan", "investors", "studio"] as const).map((plan) => (
                  <form key={plan} action={financeAction}>
                    <input type="hidden" name="id" value={production.id} />
                    <input type="hidden" name="plan" value={plan} />
                    <button className={buttonClass(plan === "cash" ? "primary" : "secondary")}>{plan}</button>
                  </form>
                ))}
              </div>
            </Card>
          ) : null}
          {production.stage === "financed" && project && !project.ended ? (
            <Card>
              <h2 className="font-black tracking-tight text-xl">Distribute</h2>
              <p className="mt-2 text-sm">Sale price about {money(production.salePrice)}, upside capped. Theatrical keeps the gross and pays a {Math.round(production.distributorFee * 100)}% distributor fee. Current plan: {production.distribution}.</p>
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
              <h2 className="font-black tracking-tight text-xl">Waterfall{production.sleeper ? " · sleeper hit" : ""}</h2>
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
