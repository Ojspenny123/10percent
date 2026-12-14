"use client";

import Link from "next/link";
import { CompareOffers } from "@/components/compare-offers";
import { CastHistory, PackageDeal } from "@/components/offer-extras";
import { acceptOfferAction, counterOfferAction, declineOfferAction } from "@/lib/local/actions";
import { Card, Empty, Explain, FlashBanner, PageHeader, buttonClass } from "@/components/ui";
import { canNegotiatePoints, formatDate, hasUpgrade, pendingConflictMessage, weeksLeftLabel } from "@/engine";
import { backendLabel, billingLabel, money } from "@/lib/format";
import { redirect } from "next/navigation";
import { useQuery, useActive } from "@/lib/local/provider";

const STATUS_TABS = [
  ["pending", "Open"],
  ["accepted", "Signed"],
  ["declined", "Passed"],
  ["expired", "Expired"],
  ["killed", "Studio walked"],
  ["actor_refused", "Actor said no"],
  ["all", "All"],
] as const;

export default function OffersPage() {
  const params = useQuery() as { q?: string; offer?: string; notice?: string; error?: string; warn?: string; saveError?: string; status?: string; view?: string };
  const active = useActive();
  if (!active) redirect("/");
  const status = params.status || "pending";
  const needle = (params.q ?? "").trim().toLowerCase();
  const offers = active.state.offers.filter((offer) => (status === "all" ? true : offer.status === status)).filter((offer) => {
    if (!needle) return true;
    const title = active.state.projects.find((item) => item.id === offer.projectId)?.title ?? "";
    const who = active.state.clients.find((item) => item.personId === offer.personId)?.name ?? "";
    return `${title} ${who} ${offer.studio}`.toLowerCase().includes(needle);
  });
  const selected = (params.offer ? active.state.offers.find((offer) => offer.id === params.offer) : undefined) ?? offers[0];
  const project = selected ? active.state.projects.find((item) => item.id === selected.projectId) : undefined;
  const client = selected ? active.state.clients.find((item) => item.personId === selected.personId) : undefined;
  const canPoints = Boolean(selected && project && canNegotiatePoints(project.kind, selected.role));
  const conflict = selected && project && client ? pendingConflictMessage(active.state, client.personId, project, selected.blocks) : null;
  return (
    <main>
      <PageHeader title="Offers" lede="Studios send these about a specific client. A greedy counter can kill the deal. The actor can still say no." />
      <FlashBanner notice={params.notice} error={params.error || params.saveError} warn={params.warn} />
      {active.state.offers.filter((offer) => offer.status === "pending").length > 1 ? (
        <p className="mb-3">
          <Link href={params.view === "compare" ? "/offers" : "/offers?view=compare"} className={buttonClass("secondary")}>{params.view === "compare" ? "Back to the list" : "Compare open offers"}</Link>
        </p>
      ) : null}
      {params.view === "compare" ? <CompareOffers state={active.state} /> : <>
      <div className="mb-4 flex gap-4 overflow-x-auto text-sm">
        {STATUS_TABS.map(([item, label]) => (
          <Link key={item} href={`/offers?status=${item}`} className={`whitespace-nowrap ${status === item ? "font-semibold text-accent" : "text-muted"}`}>{label}</Link>
        ))}
      </div>
      <form action="/offers" method="get" role="search" className="mb-4 flex flex-wrap items-center gap-2 text-sm">
        <input type="hidden" name="status" value={status} />
        <label className="sr-only" htmlFor="offer-search">Search offers by film, client or studio</label>
        <input id="offer-search" name="q" defaultValue={params.q ?? ""} placeholder="Search by film, client or studio" className="w-72 max-w-full rounded-[10px] border border-line bg-white px-3 py-2" />
        <button className={buttonClass("secondary")}>Search</button>
        {needle ? <Link href={`/offers?status=${status}`} className="text-muted underline">Clear</Link> : null}
      </form>
      {!selected && offers.length === 0 ? <Empty title="No offers in this pile" body="Advance the week. Volume follows fame, buzz, reputation, and junior agents." href="/dashboard" action="Back to the inbox" /> : (
        <div className="grid gap-4 lg:grid-cols-[0.9fr_1.1fr]">
          <ul className="space-y-2">
            {offers.map((offer) => {
              const title = active.state.projects.find((item) => item.id === offer.projectId)?.title ?? "Project";
              const who = active.state.clients.find((item) => item.personId === offer.personId)?.name ?? "Client";
              return (
                <li key={offer.id}>
                  <Link href={`/offers?status=${status}&offer=${offer.id}`} className={`block rounded-[14px] border px-4 py-3 ${selected?.id === offer.id ? "border-brand bg-wash" : "border-line bg-white"}`}>
                    <p className="font-medium">{title}</p>
                    <p className="text-sm text-muted">{who} · {offer.role} · {offer.pay === "episode" && offer.episodeFee ? `${money(offer.episodeFee)}/ep` : money(offer.fee)}{offer.pay === "pilot" ? " · pilot" : ""}{offer.status === "pending" ? ` · ${weeksLeftLabel(active.state.date, offer.expires)}` : ` · ${offer.status.replaceAll("_", " ")}`}</p>
                  </Link>
                </li>
              );
            })}
          </ul>
          {selected && project && client ? (
            <Card>
              <h2 className="font-black tracking-tight text-2xl">{project.title}</h2>
              <p className="text-sm text-muted">{project.logline}</p>
              <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <div><dt className="text-muted">Client</dt><dd><Link href={`/actors/${client.personId}`} className="hover:text-accent">{client.name}</Link></dd></div>
                <div><dt className="text-muted">Role</dt><dd>{selected.role} · {selected.character}</dd></div>
                <div><dt className="text-muted">Director</dt><dd>{project.directorName}</dd></div>
                <div><dt className="text-muted">Genre</dt><dd>{project.genres.join(" / ")}</dd></div>
                <div><dt className="text-muted">Budget</dt><dd><Explain tip={`${project.budgetTier} package.`}>{money(project.budget)}</Explain></dd></div>
                <div><dt className="text-muted">Studio</dt><dd>{project.studio}</dd></div>
                <div><dt className="text-muted">Shoot</dt><dd>{formatDate(project.shootStart)} · {project.shootWeeks} weeks</dd></div>
                <div><dt className="text-muted">Prep</dt><dd>{formatDate(project.prepStart)}</dd></div>
                <div><dt className="text-muted">Fee</dt><dd><Explain tip={selected.feeWhy}>{selected.pay === "episode" && selected.episodeFee ? `${money(selected.episodeFee)} × ${selected.episodes} eps = ${money(selected.fee)}` : money(selected.fee)}</Explain></dd></div>
                {selected.seasonNumber ? <div><dt className="text-muted">Season</dt><dd>{selected.seasonNumber}{selected.renewal ? " · renewal" : ""}</dd></div> : null}
                {selected.deal ? <div className="col-span-2"><dt className="text-muted">Deal</dt><dd>{selected.deal.style} · {selected.deal.seasons} season{selected.deal.seasons === 1 ? "" : "s"} · {Math.round(selected.deal.annualBump * 100)}% a year</dd></div> : null}
                <div><dt className="text-muted">Billing</dt><dd>{billingLabel(selected.billing)}</dd></div>
                <div><dt className="text-muted">Backend</dt><dd>{backendLabel(selected.backendStyle, selected.backend)}{selected.backend > 0 && selected.backendStyle && selected.backendStyle !== "none" ? <span className="block text-xs text-muted">{BACKEND_HELP[selected.backendStyle]}</span> : null}</dd></div>
                {selected.earningsLow != null ? <div className="col-span-2"><dt className="text-muted">Expected earnings</dt><dd>{money(selected.earningsLow)} upfront, up to {money(selected.earningsHigh ?? selected.earningsLow)} if the film hits. Commission is taken when each piece is paid, including backend months later.</dd></div> : null}
                <div><dt className="text-muted">Prestige</dt><dd><Explain tip={selected.prestigeWhy}>{selected.prestige}</Explain></dd></div>
                <div><dt className="text-muted">Risk</dt><dd><Explain tip={selected.riskWhy}>{selected.risk}</Explain></dd></div>
                <div><dt className="text-muted">Expires</dt><dd>{formatDate(selected.expires)}</dd></div>
                {selected.rivalBid ? <div className="col-span-2 border-l-4 border-pop bg-alert px-3 py-2"><dt className="font-bold text-accent">Rival bid</dt><dd>{selected.rivalBid.name} is pitching its own client for this part. Answer by {formatDate(selected.rivalBid.until)} or it goes to them.</dd></div> : null}
              </dl>
              <p className="mt-3 text-sm">{selected.scriptNote}</p>
              {selected.willingness ? <p className="mt-2 text-sm text-muted">{selected.willingness}</p> : null}
              {selected.bonuses?.length ? <p className="mt-2 text-sm">Bonuses: {selected.bonuses.map((bonus) => bonus.kind === "awards" ? `awards win ${money(bonus.amount)}` : `${bonus.multiple}x budget ${money(bonus.amount)}`).join(", ")}. Paid through the waterfall, not on signing.</p> : null}
              {selected.blocks?.length ? <p className="mt-2 text-sm">Calendar: {selected.blocks.map((block) => `${formatDate(block.start)} · ${block.weeks} weeks · ${block.episodes} eps`).join("; ")}</p> : null}
              <CastHistory state={active.state} personId={client.personId} project={project} />
              <PackageDeal state={active.state} offer={selected} />
              {conflict ? <p className="mt-3 bg-alert px-3 py-2 text-sm">{conflict}</p> : null}
              {params.warn ? (
                <form action={acceptOfferAction} className="mt-3">
                  <input type="hidden" name="offerId" value={selected.id} />
                  <input type="hidden" name="confirm" value="yes" />
                  <button className={buttonClass()}>Confirm anyway</button>
                </form>
              ) : null}
              {selected.status === "pending" ? (
                <div className="mt-4 space-y-4">
                  <div className="flex flex-wrap gap-2">
                    <form action={acceptOfferAction}>
                      <input type="hidden" name="offerId" value={selected.id} />
                      {params.warn ? <input type="hidden" name="confirm" value="yes" /> : null}
                      <button className={buttonClass()}>Accept</button>
                    </form>
                    <form action={declineOfferAction}>
                      <input type="hidden" name="offerId" value={selected.id} />
                      <button className={buttonClass("danger")}>Decline</button>
                    </form>
                  </div>
                  <div>
                    <p className="text-sm font-black">Ask for more</p>
                    <p className="mb-2 text-xs text-muted">If the studio agrees, the deal is signed on the spot. Push too far and they walk.</p>
                    <div className="flex flex-wrap gap-2">
                      {quickAsks(selected, canPoints).map((ask) => (
                        <form key={ask.label} action={counterOfferAction}>
                          <input type="hidden" name="offerId" value={selected.id} />
                          <input type="hidden" name="fee" value={ask.fee} />
                          <input type="hidden" name="billing" value={ask.billing} />
                          <input type="hidden" name="backend" value={ask.backend} />
                          {params.warn ? <input type="hidden" name="confirm" value="yes" /> : null}
                          <button className={buttonClass("secondary")}>{ask.label}</button>
                        </form>
                      ))}
                    </div>
                  </div>
                  <details>
                    <summary className="cursor-pointer text-sm font-semibold underline underline-offset-4">Write your own counter</summary>
                  <form action={counterOfferAction} className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
                    <input type="hidden" name="offerId" value={selected.id} />
                    {params.warn ? <input type="hidden" name="confirm" value="yes" /> : null}
                    <label>Fee<input name="fee" type="number" min={0} defaultValue={selected.fee} className="mt-1 w-full border border-line px-2 py-1" /></label>
                    <label>Billing (1 is top)<input name="billing" type="number" min={1} max={8} defaultValue={selected.billing} className="mt-1 w-full border border-line px-2 py-1" /></label>
                    {canPoints ? (
                      <label>Backend points<input name="backend" type="number" min={0} max={12} step="0.5" defaultValue={selected.backend} className="mt-1 w-full border border-line px-2 py-1" />{selected.backend <= 0 ? <span className="text-xs text-muted">Points won here are net points.</span> : null}</label>
                    ) : null}
                    <label>Date shift (weeks){selected.dateFlexible ? "" : " · not flexible"}<input name="dateShift" type="number" min={-4} max={4} defaultValue={0} disabled={!selected.dateFlexible} className="mt-1 w-full border border-line px-2 py-1" /></label>
                    {selected.perkAvailable ? (
                      <label className="sm:col-span-2">Perk
                        <select name="perk" className="mt-1 w-full border border-line px-2 py-1" defaultValue="">
                          <option value="">None</option>
                          <option>Producer credit</option>
                          <option>Trailer billing</option>
                          <option>First-look</option>
                        </select>
                      </label>
                    ) : null}
                    <button className={buttonClass("secondary")}>Send counter</button>
                  </form>
                  </details>
                  <p className="text-xs text-muted">{hasUpgrade(active.state, "analytics") ? `Your analytics room thinks they stop near ${money(Math.round(selected.walkAwayFee / 50_000) * 50_000 || selected.walkAwayFee)}.` : "You cannot see the studio's limit."} Bad blood with {selected.studio}: {client.studioHeat?.[selected.studio] ?? 0}.</p>
                </div>
              ) : <p className="mt-4 text-sm">This offer is {selected.status.replaceAll("_", " ")}. Nothing left to sign on it.</p>}
            </Card>
          ) : null}
        </div>
      )}
      </>}
    </main>
  );
}

const BACKEND_HELP = {
  first_dollar: "A share of what the studio takes from cinemas, from the first ticket.",
  box_office: "A share of cinema takings after the distributor's cut.",
  net: "Only pays once the film is in profit.",
} as const;

function quickAsks(offer: { fee: number; billing: number; backend: number }, canPoints: boolean) {
  const same = { fee: offer.fee, billing: offer.billing, backend: offer.backend };
  const asks = [{ ...same, label: `Fee +10% (${money(Math.round(offer.fee * 1.1))})`, fee: Math.round(offer.fee * 1.1) }];
  if (canPoints) asks.push({ ...same, label: offer.backend > 0 ? "Backend +1 point" : "Add 1 net point", backend: offer.backend + 1 });
  if (offer.billing > 1) asks.push({ ...same, label: "Better billing", billing: offer.billing - 1 });
  return asks;
}
