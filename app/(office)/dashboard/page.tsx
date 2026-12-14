"use client";

import { GuideCard } from "@/components/guide-card";
import { setGuideAction } from "@/lib/local/actions";
import { AwardNights } from "@/components/award-nights";
import { takings } from "@/engine/box-office";
import { clientGlance } from "@/lib/calendar";
import { ChallengeLine } from "@/components/challenge-line";
import { WeeklySummary } from "@/components/weekly-summary";
import Link from "next/link";
import { redirect } from "next/navigation";
import type { ReactNode } from "react";
import { acceptOfferAction, declineOfferAction, eventAction, readInboxAction, whatsNewAction } from "@/lib/local/actions";
import { Portrait } from "@/components/portrait";
import { Empty, FlashBanner, Panel, Pill, Progress, buttonClass } from "@/components/ui";
import { formatDate, money } from "@/lib/format";
import { absWeek, agencyGoals, cashWarning, clientAttention, contractEnd, informationalUnread, needsAction, openDecisions, openInvitations, presentApproach } from "@/engine";
import type { GameState } from "@/engine/types";
import { productionSlate, recentMoney, seasonGoal } from "@/lib/desk";
import { WHATS_NEW } from "@/lib/version";
import { useQuery, useActive } from "@/lib/local/provider";

type Story = {
  id: string;
  anchor?: string;
  kicker: string;
  headline: string;
  body: string;
  face?: { path: string | null; name: string };
  actions: (lead: boolean) => ReactNode;
};

export default function DashboardPage() {
  const params = useQuery() as { notice?: string; error?: string; warn?: string; saveError?: string };
  const active = useActive();
  if (!active) redirect("/");
  const { state } = active;
  for (const approach of state.approaches) presentApproach(approach);
  const clients = state.clients.filter((client) => client.agency === "player");
  const slate = productionSlate(state);
  const stories = storiesFor(state);
  const [lead, ...rest] = stories;
  const upcoming = calendar(state);
  const goal = seasonGoal(state);
  const goals = agencyGoals(state);
  const moves = recentMoney(state);
  // Open events already have their own story above.
  const happened = state.lastTurn.filter((line) => !state.events.some((event) => !event.resolved && event.title === line));
  const notes = state.inbox.filter((item) => !item.resolved && item.kind !== "approach" && !needsAction(state, item)).slice(0, 10);
  const openers = state.projects
    .filter((project) => project.kind === "film" && project.release.year === state.date.year && (project.totalGross ?? project.openingWeekend ?? 0) > 0)
    .sort((a, b) => b.release.week - a.release.week || (b.openingWeekend ?? 0) - (a.openingWeekend ?? 0))
    .slice(0, 5);
  const warning = cashWarning(state);

  const lastWeek = moves.reduce((sum, entry) => sum + entry.amount, 0);
  const need = [...(lead ? [lead] : []), ...rest];
  const level = (client: (typeof clients)[number]) => {
    const flags = clientAttention(state, client);
    if (flags.length) return { tone: "bad" as const, text: flags[0]! };
    if (client.mood === "Unhappy" || client.mood === "Furious") return { tone: "bad" as const, text: client.mood };
    if (client.mood === "Uneasy") return { tone: "warn" as const, text: client.mood };
    return { tone: "good" as const, text: client.mood };
  };

  return (
    <main className="mx-auto max-w-[1180px]">
      <h1 className="sr-only">This week</h1>
      <FlashBanner notice={params.notice} error={params.error || params.saveError} warn={params.warn} />
      {warning ? <FlashBanner error={warning} /> : null}
      <AwardNights state={state} />
      <ChallengeLine state={state} />
      <div className="mb-5"><GuideCard state={state} /></div>
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="min-w-0 space-y-5">
          {need.length > 0 ? (
            <Panel title={<>Needs you <Pill tone="bad" className="ml-1.5">{need.length}</Pill></>}>
              <ul>
                {need.slice(0, 3).map((story, index) => (
                  <li key={story.id} id={story.anchor} className="scroll-mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-[#e3eeec] py-3 first:border-t-0">
                    {story.face ? <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-wash"><Portrait path={story.face.path} name={story.face.name} /></div> : null}
                    <div className="min-w-0 flex-1 basis-64">
                      <p className="text-[15px] font-bold leading-snug text-ink">{story.headline}</p>
                      <p className="text-[13px] leading-snug text-muted">{story.body}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">{story.actions(index === 0)}</div>
                  </li>
                ))}
              </ul>
              {need.length > 3 ? (
                <details className="mt-1 border-t border-[#e3eeec]">
                  <summary className="cursor-pointer py-2.5 text-sm font-semibold text-brand">Show {need.length - 3} more</summary>
                  <ul>
                    {need.slice(3).map((story) => (
                      <li key={story.id} id={story.anchor} className="scroll-mt-6 flex flex-wrap items-center gap-x-4 gap-y-3 border-t border-[#e3eeec] py-3 first:border-t-0">
                    {story.face ? <div className="h-11 w-11 shrink-0 overflow-hidden rounded-full bg-wash"><Portrait path={story.face.path} name={story.face.name} /></div> : null}
                    <div className="min-w-0 flex-1 basis-64">
                      <p className="text-[15px] font-bold leading-snug text-ink">{story.headline}</p>
                      <p className="text-[13px] leading-snug text-muted">{story.body}</p>
                    </div>
                    <div className="flex flex-wrap gap-2">{story.actions(false)}</div>
                  </li>
                    ))}
                  </ul>
                </details>
              ) : null}
            </Panel>
          ) : clients.length === 0 ? (
            <Panel>
              <p className="text-sm font-semibold text-accent">Day one</p>
              <h2 className="mt-1 text-[28px] font-black leading-[1.1] tracking-tight">{state.agency.name} is open. The phone is quiet.</h2>
              <p className="mt-2 max-w-xl text-muted">Nobody knows the shop yet. Find a hungry unknown, offer them a fair deal, and move to next week.</p>
              <Link href="/talent?chip=affordable" className={`${buttonClass()} mt-4`}>Find your first client</Link>
            </Panel>
          ) : (
            <Panel title="Nothing needs you">
              <p className="text-sm text-muted">Press Next week. Or use the quiet to scout.</p>
            </Panel>
          )}

          {clients.length > 0 ? (
            <Panel title="What your clients are doing" aside={<Link href="/calendar" className="underline underline-offset-4">Open calendar</Link>}>
              <ul>
                {clients.slice(0, 10).map((client) => {
                  const glance = clientGlance(state, client.personId, absWeek(state.date), 1);
                  const tag = level(client);
                  return (
                    <li key={client.personId} className="border-t border-[#e3eeec] first:border-t-0">
                      <Link href={`/actors/${client.personId}`} className="flex items-center gap-3.5 py-2.5 hover:bg-[#f4faf9]">
                        <div className="h-[38px] w-[38px] shrink-0 overflow-hidden rounded-full bg-wash"><Portrait path={client.profilePath} name={client.name} /></div>
                        <div className="min-w-0 flex-1">
                          <p className="text-[15px] font-semibold leading-snug text-ink">{client.name}</p>
                          <p className="truncate text-[13px] text-muted">{glance.free ? `${glance.now}. ${glance.next}` : glance.now}</p>
                        </div>
                        <Pill tone={tag.tone}>{tag.text}</Pill>
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </Panel>
          ) : null}

          {state.recap ? <WeeklySummary recap={state.recap} /> : null}

          {happened.length > 0 || moves.length > 0 ? (
            <Panel title="Since last week">
              <ul className="text-sm">
                {happened.map((line, index) => (
                  <li key={`${index}-${line}`} className="border-t border-[#e3eeec] py-2 first:border-t-0">{line}</li>
                ))}
                {moves.map((entry, index) => (
                  <li key={`m${index}`} className="flex justify-between gap-4 border-t border-[#e3eeec] py-2 first:border-t-0">
                    <span>{entry.label}</span>
                    <span className={`font-semibold tabular-nums ${entry.amount > 0 ? "text-good" : "text-accent"}`}>{entry.amount > 0 ? "+" : "−"}{money(Math.abs(entry.amount))}</span>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          {notes.length > 0 ? (
            <Panel title="In brief" aside={informationalUnread(state) > 0 ? <form action={readInboxAction}><button className="text-xs underline underline-offset-4">Mark all read</button></form> : null}>
              <ul>
                {notes.map((item) => (
                  <li key={item.id} className="border-t border-[#e3eeec] py-2.5 first:border-t-0">
                    <p className={`text-sm ${item.read ? "font-medium" : "font-bold"}`}>{item.href ? <Link href={item.href} className="hover:text-accent">{item.title}</Link> : item.title}</p>
                    <p className="text-[13px] text-muted">{item.body}</p>
                  </li>
                ))}
              </ul>
            </Panel>
          ) : null}

          {state.whatsNewSeen ? null : (
            <Panel title="New in this edition">
              <ul className="list-disc space-y-1 pl-5 text-sm">
                {WHATS_NEW.map((line) => <li key={line}>{line}</li>)}
              </ul>
              <form action={whatsNewAction} className="mt-3"><button className={buttonClass("secondary")}>Got it</button></form>
            </Panel>
          )}
        </div>

        <aside className="space-y-5 self-start">
          <section className="grid grid-cols-2 gap-4 rounded-[14px] border border-line bg-white p-5">
            {([["Cash", money(state.agency.cash)], ["Reputation", String(state.agency.reputation)], ["Clients", String(clients.length)], ["Since last week", `${lastWeek >= 0 ? "+" : "−"}${money(Math.abs(lastWeek))}`]] as const).map(([label, value]) => (
              <div key={label}><p className="text-[12.5px] font-semibold text-muted">{label}</p><p className="text-[24px] font-black leading-tight tabular-nums text-ink">{value}</p></div>
            ))}
          </section>
          <Panel title="Season goal">
            <p className="font-bold">{goal.title}</p>
            <p className="mb-2 text-[13px] text-muted">{goal.detail}</p>
            <Progress value={goal.progress} />
          </Panel>
          <Panel title="This year">
            <ul className="space-y-3">
              {goals.filter((g) => g.span === "year").map((g) => (
                <li key={g.id}>
                  <p className="text-sm font-bold">{g.done ? "Done: " : ""}{g.title}</p>
                  <p className="mb-1 text-xs text-muted">{g.detail}</p>
                  <Progress value={g.progress} />
                </li>
              ))}
            </ul>
          </Panel>
          <Panel title="Your legacy">
            <ul className="space-y-2 text-sm">
              {goals.filter((g) => g.span === "legacy").map((g) => (
                <li key={g.id} className="flex items-start gap-2">
                  <span aria-hidden className={`mt-1 h-3 w-3 shrink-0 rounded-full ${g.done ? "bg-brand" : "border-2 border-line"}`} />
                  <span><span className={g.done ? "font-bold" : ""}>{g.title}</span><span className="block text-xs text-muted">{g.detail}</span></span>
                </li>
              ))}
            </ul>
          </Panel>
          {openers.length > 0 || slate.length > 0 ? (
            <Panel title="Your films" aside={<Link href="/productions" className="underline underline-offset-4">Productions</Link>}>
              {slate.length > 0 ? (
                <>
                  <p className="text-xs font-semibold text-muted">By release date</p>
                  <ol className="mb-3 text-sm">
                    {slate.map((row) => (
                      <li key={row.id} className="border-t border-[#e3eeec] first:border-t-0">
                        <Link href={row.href} className="flex items-center justify-between gap-3 py-2 hover:text-accent">
                          <span className="min-w-0">
                            <span className="block truncate font-medium">{row.title}</span>
                            <span className="block text-xs text-muted">{formatDate(row.opens)}{row.fixed ? "" : ", planned"} · {row.stage === "Out now" ? "out now" : row.weeksAway <= 0 ? "this week" : `${row.weeksAway} week${row.weeksAway === 1 ? "" : "s"}`}</span>
                          </span>
                          <Pill tone={row.stage === "Out now" ? "good" : row.stage === "Planning" ? "warn" : "teal"}>{row.stage}</Pill>
                        </Link>
                      </li>
                    ))}
                  </ol>
                </>
              ) : null}
              {openers.length > 0 ? (
                <>
                  <p className="text-xs font-semibold text-muted">At the box office</p>
                  <ol className="text-sm">
                    {openers.map((project) => (
                      <li key={project.id} className="flex justify-between gap-3 border-t border-[#e3eeec] py-2 first:border-t-0">
                        <Link href={`/projects/${project.id}`} className="hover:text-accent">{project.title}</Link>
                        <span className="text-right tabular-nums">{money(takings(project, state.date).total)}
                          <span className="block text-xs text-muted">{takings(project, state.date).running ? `Week ${takings(project, state.date).week}, +${money(takings(project, state.date).thisWeek)} at home` : "Run over"}</span>
                        </span>
                      </li>
                    ))}
                  </ol>
                </>
              ) : null}
            </Panel>
          ) : null}
          {upcoming.length > 0 ? (
            <Panel title="Diary">
              <ul className="text-sm">
                {upcoming.map((item) => (
                  <li key={item.id} className="border-t border-[#e3eeec] py-2 first:border-t-0"><p className="text-xs text-muted">{item.when}</p><p className="font-medium">{item.label}</p></li>
                ))}
              </ul>
            </Panel>
          ) : null}
        </aside>
      </div>
      {state.guideHidden ? <form action={setGuideAction} className="mt-6 text-sm"><input type="hidden" name="hidden" value="0" /><button className="text-muted underline underline-offset-4">Show the getting started guide</button></form> : null}
      {!lead && clients.length === 0 && notes.length === 0 ? <Empty title="No news yet" body="Headlines arrive once the weeks start moving." /> : null}
    </main>
  );
}

const main = (lead: boolean) => buttonClass(lead ? "primary" : "secondary");

function Choose({ action, fields, label, className, title }: { action: (data: FormData) => Promise<void>; fields: Record<string, string>; label: string; className: string; title?: string }) {
  return (
    <form action={action}>
      {Object.entries(fields).map(([name, value]) => (
        <input key={name} type="hidden" name={name} value={value} />
      ))}
      <button className={className} title={title}>
        {label}
      </button>
    </form>
  );
}

/** Everything waiting on the player, in the order the week-blocking banner lists it. */
function storiesFor(state: GameState): Story[] {
  const stories: Story[] = [];
  for (const row of [...openDecisions(state), ...openInvitations(state)]) {
    const event = state.events.find((item) => item.id === row.id);
    if (event) continue;
    const offer = state.offers.find((item) => item.id === row.id);
    if (offer) {
      const client = state.clients.find((item) => item.personId === offer.personId)!;
      const project = state.projects.find((item) => item.id === offer.projectId)!;
      const fee = offer.pay === "episode" && offer.episodeFee ? `${money(offer.episodeFee)} an episode` : money(offer.fee);
      stories.push({
        id: row.id,
        kicker: "Offer",
        headline: `${offer.studio} wants ${client.name} for “${project.title}”`,
        body: `${offer.role}, ${fee}. ${project.logline} Answer by ${formatDate(offer.expires)}.`,
        face: { path: client.profilePath, name: client.name },
        actions: (lead) => (
          <>
            <Link href={`/offers?offer=${offer.id}`} className={main(lead)}>
              Read the deal
            </Link>
            <Choose action={acceptOfferAction} fields={{ offerId: offer.id }} label="Accept" className={buttonClass("secondary")} />
            <Choose action={declineOfferAction} fields={{ offerId: offer.id }} label="Pass" className={buttonClass("secondary")} />
          </>
        ),
      });
      continue;
    }
    const approach = state.approaches.find((item) => item.id === row.id);
    if (approach) {
      stories.push({
        id: row.id,
        kicker: "Walk-in",
        headline: `${approach.name} wants a meeting`,
        body: `${approach.pitch} Asking ${approach.ask.commission}% for ${approach.ask.termYears} years.`,
        face: { path: approach.profilePath, name: approach.name },
        actions: (lead) => (
          <Link href={`/meetings/${approach.id}`} className={main(lead)}>
            Take the meeting
          </Link>
        ),
      });
      continue;
    }
    stories.push({
      id: row.id,
      kicker: row.href.startsWith("/talk") ? "Invitation" : "Brand deal",
      headline: row.title,
      body: "Waiting on a yes or a no.",
      actions: (lead) => (
        <Link href={row.href} className={main(lead)}>
          Decide
        </Link>
      ),
    });
  }
  const events: Story[] = state.events
    .filter((event) => !event.resolved)
    .map((event) => ({
      id: event.id,
      anchor: `event-${event.id}`,
      kicker: "Trouble and opportunity",
      headline: event.title,
      body: event.body,
      actions: (lead) =>
        event.choices.map((choice, index) => (
          <Choose key={choice.id} action={eventAction} fields={{ eventId: event.id, choice: choice.id }} label={choice.label} title={choice.hint} className={buttonClass(lead && index === 0 ? "primary" : "secondary")} />
        )),
    }));
  return [...events, ...stories];
}

function calendar(state: GameState) {
  const items: { id: string; when: string; label: string; abs: number }[] = [];
  const now = absWeek(state.date);
  for (const project of state.projects) {
    if (!project.playerInvolved || project.cancelled || project.ended) continue;
    items.push({ id: project.id + "r", when: formatDate(project.release), label: `${project.title} release`, abs: absWeek(project.release) });
  }
  for (const client of state.clients) {
    if (client.agency !== "player") continue;
    const end = contractEnd(client);
    if (end) items.push({ id: `c${client.personId}`, when: formatDate(end), label: `${client.name} contract ends`, abs: absWeek(end) });
  }
  return items.filter((item) => item.abs >= now).sort((a, b) => a.abs - b.abs).slice(0, 6);
}
