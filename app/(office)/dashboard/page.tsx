"use client";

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
import { Empty, FlashBanner, Kicker, MoodDot, Progress, SectionTitle, buttonClass } from "@/components/ui";
import { formatDate, money } from "@/lib/format";
import { absWeek, agencyGoals, cashWarning, clientAttention, contractEnd, informationalUnread, needsAction, openDecisions, openInvitations, presentApproach } from "@/engine";
import type { GameState } from "@/engine/types";
import { recentMoney, seasonGoal } from "@/lib/desk";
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

  return (
    <main>
      <h1 className="sr-only">This week</h1>
      <FlashBanner notice={params.notice} error={params.error || params.saveError} warn={params.warn} />
      {warning ? <FlashBanner error={warning} /> : null}
      <AwardNights state={state} />
      <ChallengeLine state={state} />
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_18rem]">
        <div className="min-w-0 space-y-8">
          {lead ? (
            <article id={lead.anchor} className="scroll-mt-6">
              <Kicker>Lead story · {lead.kicker}</Kicker>
              <div className="mt-2 flex gap-5">
                <div className="min-w-0 flex-1">
                  <h2 className="text-3xl font-black leading-[1.05] tracking-tight sm:text-4xl">{lead.headline}</h2>
                  <p className="mt-3 max-w-xl text-muted">{lead.body}</p>
                  <div className="mt-4 flex flex-wrap gap-2">{lead.actions(true)}</div>
                </div>
                {lead.face ? (
                  <div className="hidden h-44 w-32 shrink-0 overflow-hidden bg-wash sm:block">
                    <Portrait path={lead.face.path} name={lead.face.name} />
                  </div>
                ) : null}
              </div>
            </article>
          ) : clients.length === 0 ? (
            <article>
              <Kicker>Day one</Kicker>
              <h2 className="mt-2 text-3xl font-black leading-[1.05] tracking-tight sm:text-4xl">{state.agency.name} is open. The phone is quiet.</h2>
              <p className="mt-3 max-w-xl text-muted">Nobody knows the shop yet. Find a hungry unknown, offer them a fair deal, and move to next week.</p>
              <Link href="/talent?chip=affordable" className={`${buttonClass()} mt-4`}>
                Find your first client
              </Link>
            </article>
          ) : (
            <article>
              <Kicker>All clear</Kicker>
              <h2 className="mt-2 text-3xl font-black leading-[1.05] tracking-tight sm:text-4xl">Nothing needs you. Run the week.</h2>
              <p className="mt-3 max-w-xl text-muted">Press Next week above. Or use the quiet to scout.</p>
            </article>
          )}

          {rest.length > 0 ? (
            <div className="grid gap-x-8 border-t border-brand sm:grid-cols-2">
              {rest.map((story) => (
                <article key={story.id} id={story.anchor} className="scroll-mt-6 border-b border-line py-4">
                  <Kicker>{story.kicker}</Kicker>
                  <h3 className="mt-1 text-xl font-black leading-tight tracking-tight">{story.headline}</h3>
                  <p className="mt-2 text-sm text-muted">{story.body}</p>
                  <div className="mt-3 flex flex-wrap gap-2">{story.actions(false)}</div>
                </article>
              ))}
            </div>
          ) : null}

          {state.recap ? <WeeklySummary recap={state.recap} /> : null}

          {happened.length > 0 || moves.length > 0 ? (
            <section>
              <SectionTitle>Since last week</SectionTitle>
              <ul className="divide-y divide-line text-sm">
                {happened.map((line, index) => (
                  <li key={`${index}-${line}`} className="py-2">
                    {line}
                  </li>
                ))}
                {moves.map((entry, index) => (
                  <li key={`m${index}`} className="flex justify-between gap-4 py-2">
                    <span>{entry.label}</span>
                    <span className={`font-semibold tabular-nums ${entry.amount > 0 ? "text-good" : "text-accent"}`}>
                      {entry.amount > 0 ? "+" : "−"}
                      {money(Math.abs(entry.amount))}
                    </span>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {notes.length > 0 ? (
            <section>
              <div className="flex items-end justify-between border-b-2 border-brand pb-1">
                <h2 className="text-sm font-black uppercase tracking-widest">In brief</h2>
                {informationalUnread(state) > 0 ? (
                  <form action={readInboxAction}>
                    <button className="text-xs underline underline-offset-4">Mark all read</button>
                  </form>
                ) : null}
              </div>
              <ul className="divide-y divide-line">
                {notes.map((item) => (
                  <li key={item.id} className="py-3">
                    <p className={item.read ? "font-medium" : "font-black"}>
                      {item.href ? (
                        <Link href={item.href} className="hover:text-accent">
                          {item.title}
                        </Link>
                      ) : (
                        item.title
                      )}
                    </p>
                    <p className="text-sm text-muted">{item.body}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}

          {state.whatsNewSeen ? null : (
            <section className="border border-line p-4 text-sm">
              <p className="font-black">New in this edition</p>
              <ul className="mt-2 list-disc space-y-1 pl-5">
                {WHATS_NEW.map((line) => (
                  <li key={line}>{line}</li>
                ))}
              </ul>
              <form action={whatsNewAction} className="mt-3">
                <button className={buttonClass("secondary")}>Got it</button>
              </form>
            </section>
          )}
        </div>

        <aside className="space-y-8 self-start bg-wash p-4">
          <section>
            <SectionTitle>Season goal</SectionTitle>
            <p className="mt-2 font-black">{goal.title}</p>
            <p className="mb-2 text-sm text-muted">{goal.detail}</p>
            <Progress value={goal.progress} />
          </section>
          <section>
            <SectionTitle>This year</SectionTitle>
            <ul className="mt-2 space-y-3">
              {goals.filter((g) => g.span === "year").map((g) => (
                <li key={g.id}>
                  <p className="text-sm font-bold">{g.done ? "Done: " : ""}{g.title}</p>
                  <p className="mb-1 text-xs text-muted">{g.detail}</p>
                  <Progress value={g.progress} />
                </li>
              ))}
            </ul>
          </section>
          <section>
            <SectionTitle>Your legacy</SectionTitle>
            <ul className="mt-2 space-y-2 text-sm">
              {goals.filter((g) => g.span === "legacy").map((g) => (
                <li key={g.id} className="flex items-start gap-2">
                  <span aria-hidden className={`mt-1 h-3 w-3 shrink-0 rounded-full ${g.done ? "bg-brand" : "border-2 border-line"}`} />
                  <span><span className={g.done ? "font-bold" : ""}>{g.title}</span><span className="block text-xs text-muted">{g.detail}</span></span>
                </li>
              ))}
            </ul>
          </section>
          <section>
            <SectionTitle>Your clients</SectionTitle>
            {clients.length === 0 ? <p className="mt-2 text-sm text-muted">Nobody signed yet.</p> : null}
            <ul className="divide-y divide-line">
              {clients.slice(0, 8).map((client) => {
                const glance = clientGlance(state, client.personId, absWeek(state.date), 1);
                const flags = clientAttention(state, client);
                return (
                  <li key={client.personId} className="py-2">
                    <Link href={`/actors/${client.personId}`} className="flex items-center justify-between gap-2 hover:text-accent">
                      <span className="font-semibold">{client.name}</span>
                      <MoodDot mood={client.mood} />
                    </Link>
                    <p className="text-sm text-muted">{glance.free ? `${glance.now}. ${glance.next}` : glance.now}</p>
                    {flags.length ? <p className="text-xs font-semibold text-accent">{flags.join(" · ")}</p> : null}
                  </li>
                );
              })}
            </ul>
            {clients.length > 0 ? <Link href="/calendar" className="mt-2 inline-block text-sm font-semibold underline hover:text-accent">See everyone&apos;s calendar</Link> : null}
          </section>
          {openers.length > 0 ? (
            <section>
              <SectionTitle>At the box office</SectionTitle>
              <ol className="divide-y divide-line text-sm">
                {openers.map((project) => (
                  <li key={project.id} className="flex justify-between gap-3 py-2">
                    <Link href={`/projects/${project.id}`} className="hover:text-accent">
                      {project.title}
                    </Link>
                    <span className="text-right tabular-nums">
                      {money(takings(project, state.date).total)}
                      <span className="block text-xs text-muted">
                        {takings(project, state.date).running ? `Week ${takings(project, state.date).week}, +${money(takings(project, state.date).thisWeek)} at home` : "Run over"}
                      </span>
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          ) : null}
          {upcoming.length > 0 ? (
            <section>
              <SectionTitle>Diary</SectionTitle>
              <ul className="divide-y divide-line text-sm">
                {upcoming.map((item) => (
                  <li key={item.id} className="py-2">
                    <p className="text-xs text-muted">{item.when}</p>
                    <p className="font-medium">{item.label}</p>
                  </li>
                ))}
              </ul>
            </section>
          ) : null}
        </aside>
      </div>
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
