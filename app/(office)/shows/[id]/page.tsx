"use client";

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { useState } from "react";
import { Panel, PageHeader, Pill, buttonClass } from "@/components/ui";
import { showAbandonAction, showAcceptAction, showAddCastAction, showCastAction, showConceptAction, showDropCastAction, showPilotAction, showSellAction, showUncastAction } from "@/lib/local/actions";
import { SHOW_FORMATS, SHOW_TIERS, canRecast, episodeCost, formatDate, libraryValue, pilotCostOf, showForecast, showTitle } from "@/engine";
import { money } from "@/lib/format";
import { useActive, useQuery, useRouteParams } from "@/lib/local/provider";

function Cash({ value }: { value: number }) {
  return <span className={value < 0 ? "text-accent" : ""}>{value < 0 ? "-" : ""}{money(Math.abs(value))}</span>;
}

export default function ShowPage() {
  const { id } = useRouteParams<{ id: string }>();
  const query = useQuery() as { notice?: string; error?: string };
  const active = useActive();
  if (!active) redirect("/");
  const state = active.state;
  const show = state.ownShows?.find((row) => row.id === id);
  if (!show) notFound();
  const project = state.projects.find((row) => row.id === show.projectId);
  const [seasons, setSeasons] = useState(5);
  const [start, setStart] = useState(8);
  const mine = state.clients.filter((client) => client.agency === "player" && client.contract);
  const inShow = new Set(show.cast.map((slot) => slot.personId));
  const free = mine.filter((client) => !inShow.has(client.personId));
  const format = SHOW_FORMATS.find((row) => row.format === show.format)!;
  const net = show.totals.licence + show.totals.ads + show.totals.sales - show.totals.spent;
  const recast = project ? canRecast(state, project) : false;
  const castPicker = (action: typeof showCastAction, label: string) => (
    <form action={action} className="mt-3 flex flex-wrap items-end gap-3 text-sm">
      <input type="hidden" name="id" value={show.id} />
      <label className="font-semibold">Client
        <select name="personId" className="mt-1 block min-h-11 rounded-[10px] border border-line bg-white px-3 font-normal">{free.map((client) => <option key={client.personId} value={client.personId}>{client.name}</option>)}</select>
      </label>
      <label className="font-semibold">Part
        <select name="role" className="mt-1 block min-h-11 rounded-[10px] border border-line bg-white px-3 font-normal"><option>Series Regular</option><option>Lead</option></select>
      </label>
      {show.format !== "limited" ? (
        <label className="font-semibold">Seasons signed for
          <input type="number" name="seasons" min={1} max={7} value={seasons} onChange={(e) => setSeasons(Number(e.target.value))} className="mt-1 block min-h-11 w-24 rounded-[10px] border border-line bg-white px-3 font-normal" />
        </label>
      ) : null}
      <button type="submit" disabled={free.length === 0} className={buttonClass("secondary")}>{label}</button>
    </form>
  );
  return (
    <main>
      <PageHeader title={showTitle(show)} lede={`${show.genre}. ${format.name}, ${SHOW_TIERS[show.tier].name.toLowerCase()}. ${project ? `On ${project.network}.` : ""}`}>
        <Link href="/shows" className={buttonClass("secondary")}>All shows</Link>
      </PageHeader>
      {query.notice ? <p className="mb-3 rounded-[10px] bg-wash px-3 py-2 text-sm">{query.notice}</p> : null}
      {query.error ? <p className="mb-3 rounded-[10px] bg-alert px-3 py-2 text-sm" role="alert">{query.error}</p> : null}

      {show.stage === "development" ? (
        <Panel title="1. Pick the pitch" className="mb-4">
          <div className="grid gap-3 sm:grid-cols-3">
            {show.concepts.map((concept, index) => (
              <form key={concept.title} action={showConceptAction} className={`rounded-[12px] border-2 p-3 text-sm ${show.conceptIndex === index ? "border-brand bg-wash" : "border-line"}`}>
                <input type="hidden" name="id" value={show.id} />
                <input type="hidden" name="index" value={index} />
                <p className="font-bold">{concept.title}</p>
                <p className="mt-1 text-muted">{concept.logline}</p>
                <p className="mt-2 tabular-nums">Script {concept.scriptQuality}, hook {concept.hook}</p>
                <button type="submit" className={`${buttonClass("secondary")} mt-2`}>{show.conceptIndex === index ? "Chosen" : "Choose this"}</button>
              </form>
            ))}
          </div>
        </Panel>
      ) : null}

      {show.stage === "development" || show.stage === "pilot" ? (
        <Panel title="2. Cast" className="mb-4" aside={<span className="text-muted">A long deal keeps them on the show for every season</span>}>
          {show.cast.length === 0 ? <p className="text-sm text-muted">Nobody yet. Star power helps the pitch.</p> : (
            <ul className="space-y-2 text-sm">
              {show.cast.map((slot) => (
                <li key={slot.personId} className="flex flex-wrap items-center justify-between gap-2">
                  <span><strong>{slot.name}</strong>, {slot.role}, {money(slot.episodeFee)} an episode{slot.seasons > 1 ? `, signed for ${slot.seasons} seasons` : ""}</span>
                  {show.stage === "development" ? (
                    <form action={showUncastAction}><input type="hidden" name="id" value={show.id} /><input type="hidden" name="personId" value={slot.personId} /><button type="submit" className={buttonClass("secondary")}>Take out</button></form>
                  ) : null}
                </li>
              ))}
            </ul>
          )}
          {show.stage === "development" && free.length > 0 ? castPicker(showCastAction, "Add to the cast") : null}
          {show.stage === "development" && free.length === 0 && mine.length === 0 ? <p className="mt-2 text-sm text-muted">You need a signed client first.</p> : null}
          <p className="mt-3 text-sm text-muted">Each episode costs about {money(episodeCost(show))} with this cast.</p>
        </Panel>
      ) : null}

      {show.stage === "development" || (show.stage === "passed" && !show.retooled) ? (
        <Panel title={show.stage === "passed" ? "Reshoot the pilot" : "3. Shoot the pilot"} className="mb-4">
          <p className="text-sm text-muted">A pilot is three weeks of shooting. {show.stage === "passed" ? `A reshoot costs ${money(Math.round(pilotCostOf(show) * 0.45))}. It can only be done once.` : `It costs ${money(pilotCostOf(show))}, which is not coming back if nobody buys it.`}</p>
          <form action={showPilotAction} className="mt-3 flex flex-wrap items-end gap-3 text-sm">
            <input type="hidden" name="id" value={show.id} />
            <label className="font-semibold">Starts in (weeks)
              <input type="number" name="weeks" min={3} max={40} defaultValue={6} className="mt-1 block min-h-11 w-24 rounded-[10px] border border-line bg-white px-3 font-normal" />
            </label>
            <button type="submit" disabled={show.conceptIndex == null || show.cast.length === 0} className={buttonClass()}>{show.stage === "passed" ? "Reshoot the pilot" : "Shoot the pilot"}</button>
          </form>
          {show.conceptIndex == null || show.cast.length === 0 ? <p className="mt-2 text-sm text-muted">Pick a pitch and cast someone first.</p> : null}
        </Panel>
      ) : null}

      {show.stage === "pilot" && show.pilotStart ? (
        <Panel title="Pilot shooting" className="mb-4"><p className="text-sm">Shoots from {formatDate(show.pilotStart)}. The networks see it a week after it wraps.</p></Panel>
      ) : null}

      {show.stage === "pitch" ? (
        <Panel title="Networks" className="mb-4" aside={show.pilotQuality != null ? <Pill tone="teal">Pilot scored {show.pilotQuality}</Pill> : null}>
          {show.bids.length === 0 ? <p className="text-sm">The networks are watching the pilot. Answers by {show.decision ? formatDate(show.decision) : "soon"}.</p> : (
            <ul className="space-y-3">
              {show.bids.map((bid, index) => {
                const forecast = showForecast(show, bid);
                return (
                  <li key={bid.network} className="rounded-[12px] border border-line p-3 text-sm">
                    <p className="font-bold">{bid.network}: {bid.episodes} episodes</p>
                    <p className="mt-1 tabular-nums">Season cost {money(forecast.cost)}. The network pays {money(forecast.licence)} ({Math.round(bid.licenceRatio * 100)}%). You carry <Cash value={-forecast.deficit} /> a season.</p>
                    <p className="mt-1 text-muted">You make it back from ad revenue and from selling streaming rights once it has aired. Open until {formatDate(bid.expires)}.</p>
                    <form action={showAcceptAction} className="mt-2 flex flex-wrap items-end gap-3">
                      <input type="hidden" name="id" value={show.id} />
                      <input type="hidden" name="bid" value={index} />
                      <label className="font-semibold">Shoot starts in (weeks)
                        <input type="number" name="weeks" min={6} max={40} value={start} onChange={(e) => setStart(Number(e.target.value))} className="mt-1 block min-h-11 w-24 rounded-[10px] border border-line bg-white px-3 font-normal" />
                      </label>
                      <button type="submit" className={buttonClass()}>Take this order</button>
                    </form>
                  </li>
                );
              })}
            </ul>
          )}
        </Panel>
      ) : null}

      {show.stage === "passed" ? (
        <Panel title="Nobody bought it" className="mb-4"><p className="text-sm">Every network passed or the offers ran out. {show.retooled ? "You have already reshot it once." : "You can reshoot the pilot once."}</p></Panel>
      ) : null}

      {project ? (
        <>
          <Panel title="Money" className="mb-4" aside={<span className="text-sm text-muted">{project.seasons.length} {project.seasons.length === 1 ? "season" : "seasons"}, {project.seasons.reduce((sum, row) => sum + row.episodes, 0)} episodes</span>}>
            <dl className="grid grid-cols-2 gap-4 sm:grid-cols-5 text-sm">
              <div><dt className="text-muted">Spent</dt><dd className="text-lg font-black tabular-nums">{money(show.totals.spent)}</dd></div>
              <div><dt className="text-muted">Network</dt><dd className="text-lg font-black tabular-nums">{money(show.totals.licence)}</dd></div>
              <div><dt className="text-muted">Ads</dt><dd className="text-lg font-black tabular-nums">{money(show.totals.ads)}</dd></div>
              <div><dt className="text-muted">Streaming sales</dt><dd className="text-lg font-black tabular-nums">{money(show.totals.sales)}</dd></div>
              <div><dt className="text-muted">Net</dt><dd className="text-lg font-black tabular-nums"><Cash value={net} /></dd></div>
            </dl>
            <p className="mt-3 text-sm text-muted">Each season the network pays about {Math.round((show.licenceRatio ?? 0) * 100)}% of the cost while you shoot. Ads add a share per episode. A hit that runs sells for far more.</p>
          </Panel>

          {show.offers.length > 0 ? (
            <Panel title="Streaming services want it" className="mb-4">
              <ul className="space-y-2 text-sm">
                {show.offers.map((offer) => (
                  <li key={offer.id} className="flex flex-wrap items-center justify-between gap-2">
                    <span><strong>{offer.buyer}</strong>: {money(offer.amount)} for {offer.kind === "syndication" ? "reruns of the whole show" : `streaming through season ${offer.throughSeason}`}. Open until {formatDate(offer.expires)}.</span>
                    <form action={showSellAction}><input type="hidden" name="id" value={show.id} /><input type="hidden" name="offer" value={offer.id} /><button type="submit" className={buttonClass()}>Sell</button></form>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : (() => {
            const value = libraryValue(show, project);
            return value ? <p className="mb-4 text-sm text-muted">Streaming services would pay about {money(value.amount)} for what has aired. They make offers when a season ends.</p> : null;
          })()}

          <Panel title="Cast" className="mb-4" aside={<Link href={`/projects/${project.id}`} className="text-accent hover:underline">Open the show page</Link>}>
            <ul className="space-y-2 text-sm">
              {project.cast.filter((member) => member.active && !member.writtenOut).map((member) => (
                <li key={member.personId} className="flex flex-wrap items-center justify-between gap-2">
                  <span><strong>{member.name}</strong>, {member.role}, {money(member.episodeFee ?? 0)} an episode{member.seriesDeal && member.seriesDeal.seasons > 1 ? `, season ${member.seriesDeal.seasonsServed} of ${member.seriesDeal.seasons} signed` : ""}</span>
                  {recast ? <form action={showDropCastAction}><input type="hidden" name="id" value={show.id} /><input type="hidden" name="personId" value={member.personId} /><button type="submit" className={buttonClass("danger")}>Replace</button></form> : null}
                </li>
              ))}
            </ul>
            {recast ? (
              <>
                <p className="mt-3 text-sm text-muted">The cast can change now, before the next shoot. Letting someone go early costs a buyout if they are signed for more seasons.</p>
                {free.some((client) => !project.cast.some((member) => member.personId === client.personId && member.active && !member.writtenOut)) ? castPicker(showAddCastAction, "Add to the show") : null}
              </>
            ) : <p className="mt-3 text-sm text-muted">The cast is locked while a season is being shot or is on air. It opens between seasons.</p>}
          </Panel>
        </>
      ) : null}

      {show.stage === "development" || show.stage === "passed" ? (
        <form action={showAbandonAction}><input type="hidden" name="id" value={show.id} /><button type="submit" className={buttonClass("danger")}>Drop this show</button></form>
      ) : null}
    </main>
  );
}
