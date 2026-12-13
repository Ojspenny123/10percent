"use client";

import { Crumb } from "@/components/nav";
import { LEVEL_NAMES, LEVEL_RANK, levelOf } from "@/engine/award-shows";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { ClientCalendar } from "@/components/calendar";
import { PendingOffers } from "@/components/offer-actions";
import { PlanAndPeople } from "@/components/plan-and-people";
import { Attributes, DirectedTable, DirectorFranchises, Facts, JobsTable, ProfileHeader, type Fact } from "@/components/profile";
import { Card, Explain, MoodDot, Pill, Progress, SectionTitle, StatusBadge, buttonClass } from "@/components/ui";
import { ageOn, clientFromCatalog, fameScore, formatDate, homeMarket, livingCatalog, personBlocks, phaseAt, workStatus } from "@/engine";
import { money } from "@/lib/format";
import { genderLabel } from "@/engine/people";
import { absWeek, contractEnd } from "@/engine/schedule";
import type { CatalogPerson, Client, GameState } from "@/engine/types";
import { releaseAction, renewAction, signAction } from "@/lib/local/actions";
import { clientCalendar, clientGlance } from "@/lib/calendar";
import { clientWant } from "@/lib/desk";
import { actingAttributes, directedFilms, directorFranchises, directingAttributes, franchiseRecords, jobRecords } from "@/lib/profile";
import { useQuery, useRouteParams, useActive, useCatalog } from "@/lib/local/provider";

export default function ActorPage() {
  const { id } = useRouteParams<{ id: string }>();
  const query = useQuery() as { tab?: string; page?: string; notice?: string; error?: string };
  const personId = Number(id);
  const active = useActive();
  if (!active) redirect("/");
  const { state } = active;
  const catalog = useCatalog();
  const asActor = livingCatalog(state, catalog).actors.find((row) => row.id === personId) ?? catalog.actors.find((row) => row.id === personId);
  const asDirector = catalog.directors.find((row) => row.id === personId);
  const person = asActor ?? asDirector;
  const client = state.clients.find((row) => row.personId === personId);
  if (!person && !client) notFound();
  // Someone not on any books still gets a full card, built the way signing would build it.
  const card = client ?? clientFromCatalog(person!, "unsigned", state.date, null);
  const directorOnly = Boolean(asDirector && !asActor);
  const directs = Boolean(asDirector) || card.primaryFocus === "Director" || card.primaryFocus === "Both" || Boolean(card.directingCredits?.length);
  const mine = card.agency === "player";
  const asked = query.tab === "schedule" ? "calendar" : query.tab === "credits" ? "career" : query.tab;
  const tabs = ["overview", "calendar", "career", "verdicts", "contract", "awards"];
  const tab = asked && tabs.includes(asked) ? asked : "overview";
  const page = Math.min(9, Math.max(0, Math.floor(Number(query.page) || 0)));
  const work = workStatus(state, personId);
  const jobs = jobRecords(state, personId);
  const directed = directedFilms(state, personId);
  const projects = state.projects.filter((project) => project.clientDirector?.personId === personId || project.cast.some((member) => member.personId === personId && !member.writtenOut) || project.openRole?.forPersonId === personId);
  const age = ageOn(card.birthday, state.date);
  const wins = card.awards.filter((award) => award.result === "won").length;
  const line = [
    directorOnly ? "Director" : card.primaryFocus === "Director" || card.primaryFocus === "Both" ? "Actor and director" : "Actor",
    age == null ? "Age unknown" : `Age ${age}`,
    card.nationality ?? "Nationality unknown",
    genderLabel(card.gender),
  ].join(" · ");
  const directing = directingAttributes(asDirector ?? person, client);
  const figures: Fact[] = directorOnly
    ? [
        { label: "Acclaim", value: directing[0]?.value ?? "—" },
        { label: "Pull", value: directing[1]?.value ?? "—" },
        { label: "Directed in this game", value: directed.length },
        { label: "Box office as director", value: money(directed.reduce((sum, film) => sum + (film.gross ?? 0), 0)) },
      ]
    : [
        { label: "Fame score", value: fameScore(card.stats, wins) },
        { label: "Jobs in this game", value: jobs.length },
        { label: directed.length ? "Box office, acting and directing" : "Box office", value: money(jobs.reduce((sum, job) => sum + (job.gross ?? 0), 0) + directed.filter((film) => !jobs.some((job) => job.projectId === film.projectId)).reduce((sum, film) => sum + (film.gross ?? 0), 0)) },
        { label: "Awards won", value: wins },
      ];
  return (
    <main>
      <Crumb label={card.name} />
      <ProfileHeader
        name={card.name}
        path={card.profilePath}
        line={line}
        figures={figures}
        badges={
          <>
            <Pill tone={mine ? "good" : "teal"}>{card.retired ? "Retired" : mine ? "Your client" : card.agency === "rival" ? "With a rival" : "Unsigned"}</Pill>
            {directorOnly ? null : (
              <>
                <Pill>{card.fame}, {card.careerStage.toLowerCase()}</Pill>
                <StatusBadge status={work.status} />
              </>
            )}
            {mine ? <span className="rounded-full bg-wash px-2.5 py-0.5"><MoodDot mood={card.mood} /></span> : null}
          </>
        }
      />
      {query.notice ? <p className="mt-3 bg-wash px-3 py-2 text-sm">{query.notice}</p> : null}
      {query.error ? <p className="mt-3 bg-alert px-3 py-2 text-sm">{query.error}</p> : null}
      <nav aria-label="Profile pages" className="mt-4 flex gap-5 overflow-x-auto border-b border-line py-3 text-sm">
        {tabs.map((item) => (
          <Link key={item} href={`/actors/${personId}?tab=${item}`} aria-current={tab === item ? "page" : undefined} className={tab === item ? "font-semibold capitalize text-accent" : "capitalize text-muted"}>
            {item}
          </Link>
        ))}
      </nav>
      <div className="mt-5">
        {tab === "overview" ? <PlanAndPeople state={state} card={card} mine={mine} /> : null}
        {tab === "overview" ? <Overview card={card} person={person} state={state} directorOnly={directorOnly} directs={directs} /> : null}
        {tab === "calendar" ? (
          <div className="space-y-6">
            <PendingOffers state={state} personId={personId} back={`/actors/${personId}?tab=calendar`} />
            <ClientCalendar months={clientCalendar(state, personId, page)} today={absWeek(state.date)} page={page} href={(next) => `/actors/${personId}?tab=calendar&page=${next}`} />
            <Schedule state={state} projects={projects} personId={personId} />
          </div>
        ) : null}
        {tab === "career" ? <Career card={card} state={state} personId={personId} directorOnly={directorOnly} directs={directs} /> : null}
        {tab === "verdicts" ? <Verdicts client={client} /> : null}
        {tab === "contract" ? <Contract client={client} personId={personId} date={state.date} /> : null}
        {tab === "awards" ? <Awards client={client} /> : null}
      </div>
    </main>
  );
}

function Overview({ card, person, state, directorOnly, directs }: { card: Client; person: CatalogPerson | undefined; state: GameState; directorOnly: boolean; directs: boolean }) {
  const { personId } = card;
  const mine = card.agency === "player" && card.contract;
  const end = mine ? contractEnd(card) : null;
  const glance = clientGlance(state, personId, absWeek(state.date), 1);
  const jobs = jobRecords(state, personId);
  const form = jobs.filter((job) => job.result).slice(0, 5);
  const directing = directingAttributes(person, card.agency === "unsigned" && !card.directingCredits ? undefined : card);
  const pilot = state.projects.find((project) => project.pilot && (project.pilot.status === "awaiting" || project.pilot.status === "retooled" || project.pilot.status === "shooting") && project.cast.some((member) => member.personId === personId && member.active));
  const holds = state.holds.filter((hold) => hold.personId === personId && absWeek(hold.until ?? hold.end) >= absWeek(state.date));
  const max = Math.max(...card.history.map((point) => point.score), 1);
  const rival = card.rivalId ? state.rivals.find((row) => row.id === card.rivalId) : undefined;
  return (
    <div className="space-y-8">
      <div className="grid gap-6 lg:grid-cols-4">
        <div className="grid content-start gap-6 sm:grid-cols-2 lg:col-span-3 lg:grid-cols-3">
          {directorOnly ? null : actingAttributes(card).map((group) => <Attributes key={group.group} {...group} />)}
          {directs && directing.length ? <Attributes group="Directing" rows={directing} /> : null}
          <Facts
            title="Profile"
            rows={[
              ...(person?.placeOfBirth ? [{ label: "Born in", value: person.placeOfBirth }] : []),
              { label: "Home market", value: <span className="capitalize">{homeMarket(card.nationality, state.agency.cityId)}</span> },
              { label: "Best genres", value: card.preferredGenres.join(", ") || "—" },
              ...(directorOnly ? [] : [{ label: "Works mostly in", value: card.medium }]),
              ...(card.socialReach ? [{ label: "Social reach", value: card.socialReach }] : []),
            ]}
          />
        </div>
        <div className="space-y-4">
          <Facts
            title="Representation"
            rows={
              mine
                ? [
                    { label: "Commission", value: `${card.contract!.commission}%` },
                    { label: "Contract ends", value: end ? formatDate(end) : "—" },
                    { label: "Loyalty", value: card.loyalty },
                    { label: "Looked after by", value: state.agents?.find((row) => row.id === card.agentId)?.name ?? "You" },
                  ]
                : [{ label: "Agency", value: rival?.name ?? (card.agency === "rival" ? "A rival" : "None") }]
            }
          />
          {mine ? <p className="text-sm"><span className="font-semibold">Wants:</span> {clientWant(card)}</p> : null}
          {mine ? (
            <Facts title="This week" rows={[]}>
              <p className="pt-2 text-sm font-semibold">{glance.now}</p>
              {glance.next ? <p className="text-sm text-muted">{glance.next}</p> : null}
              <Link href={`/actors/${personId}?tab=calendar`} className="text-sm underline">Open calendar</Link>
            </Facts>
          ) : null}
          {directorOnly ? null : (
            <Facts title="Recent form" rows={form.map((job) => ({ label: job.title, value: job.result }))}>
              {form.length ? null : <p className="pt-2 text-sm text-muted">Nothing released or renewed yet.</p>}
            </Facts>
          )}
          {mine ? (
            <Facts title="Scout notes" rows={[]}>
              {card.revealedHints.length ? <ul className="list-disc space-y-1 pl-4 pt-2 text-sm">{card.revealedHints.map((hint) => <li key={hint}>{hint}</li>)}</ul> : <p className="pt-2 text-sm text-muted">Nothing revealed yet. A scout, or a finished job, will surface a hint.</p>}
            </Facts>
          ) : null}
        </div>
      </div>
      {mine || card.retired ? null : <Unsigned personId={personId} name={card.name} />}
      {directorOnly ? null : (
        <section>
          <SectionTitle>Jobs and results</SectionTitle>
          <JobsTable jobs={jobs} franchises={franchiseRecords(state, personId, jobs)} />
        </section>
      )}
      {directs ? (
        <section>
          <SectionTitle>Directed in this game</SectionTitle>
          <DirectedTable films={directedFilms(state, personId)} />
          <DirectorFranchises franchises={directorFranchises(state, personId)} />
        </section>
      ) : null}
      <div className="grid gap-4 lg:grid-cols-2">
        {!directorOnly && card.history.length > 1 ? (
          <Card>
            <h2 className="text-xl font-black tracking-tight">Fame over time</h2>
            <svg viewBox="0 0 240 80" className="mt-3 h-24 w-full" role="img" aria-label="Fame score over time">
              <polyline fill="none" stroke="#c2255c" strokeWidth="2" points={card.history.map((point, index) => `${(index / Math.max(1, card.history.length - 1)) * 230 + 4},${76 - (point.score / max) * 68}`).join(" ")} />
            </svg>
          </Card>
        ) : null}
        {pilot?.pilot ? (
          <Card>
            <h2 className="font-black tracking-tight text-xl">Pilot — awaiting decision</h2>
            <p className="mt-1 text-sm"><Link href={`/projects/${pilot.id}`} className="hover:text-accent">{pilot.title}</Link></p>
            <p className="text-sm text-muted">Decision {formatDate(pilot.pilot.decision)}. Option: {pilot.pilot.optionRole}, ${pilot.pilot.optionFee.toLocaleString("en-US")} an episode, {pilot.pilot.optionSeasons} seasons.</p>
          </Card>
        ) : null}
        {holds.length ? (
          <Card>
            <h2 className="font-black tracking-tight text-xl">Holds</h2>
            <ul className="mt-2 space-y-1 text-sm">
              {holds.map((hold) => (
                <li key={hold.id}>{hold.kind === "pilot" ? "On hold (pilot)" : hold.kind === "franchise" ? "Franchise" : hold.kind === "series" ? "Series lock" : "Personal"} · {hold.reason} · {formatDate(hold.start)} to {formatDate(hold.until ?? hold.end)}</li>
              ))}
            </ul>
          </Card>
        ) : null}
        {card.franchises.length ? (
          <Card>
            <h2 className="font-black tracking-tight text-xl">Franchise deals</h2>
            <ul className="mt-2 space-y-2 text-sm">
              {card.franchises.map((lock) => (
                <li key={lock.id}>
                  <p className="font-medium">{lock.title}</p>
                  <ul>
                    {lock.films.map((film) => (
                      <li key={film.number}>Film {film.number} · {formatDate(film.prep)} · {money(film.fee)} · {film.status}</li>
                    ))}
                  </ul>
                </li>
              ))}
            </ul>
          </Card>
        ) : null}
      </div>
    </div>
  );
}

function Unsigned({ personId, name }: { personId: number; name: string }) {
  return (
    <Card>
      <h2 className="font-black tracking-tight text-xl">{name} is unsigned, or with someone else</h2>
      <form action={signAction} className="mt-3 flex flex-wrap items-end gap-3 text-sm">
        <input type="hidden" name="personId" value={personId} />
        <input type="hidden" name="back" value={`/actors/${personId}`} />
        <label>Commission %<input name="commission" type="number" min={5} max={20} defaultValue={10} className="mt-1 block w-24 border border-line px-2 py-1" /></label>
        <label>Years<input name="years" type="number" min={1} max={5} defaultValue={2} className="mt-1 block w-24 border border-line px-2 py-1" /></label>
        <label className="flex items-center gap-2"><input type="checkbox" name="exclusive" defaultChecked /> Exclusive</label>
        <label className="flex items-center gap-2"><input type="checkbox" name="exitClause" defaultChecked /> Exit clause</label>
        <button className={buttonClass()}>Offer representation</button>
      </form>
    </Card>
  );
}

function Schedule({ state, projects, personId }: { state: GameState; projects: GameState["projects"]; personId: number }) {
  const stateDate = state.date;
  const rows = projects.map((project) => ({ project, phase: phaseAt(project, stateDate) })).sort((a, b) => absWeek(a.project.prepStart) - absWeek(b.project.prepStart));
  const blocked = personBlocks(state, personId).map((block) => ({ start: block.start, end: block.end, title: state.projects.find((project) => project.id === block.projectId)?.title ?? "Hold" }));
  const gaps: string[] = [];
  let cursor = absWeek(stateDate);
  const horizon = cursor + 36;
  const ordered = blocked.sort((a, b) => a.start - b.start);
  for (const block of ordered) {
    if (block.end < cursor) continue;
    if (block.start > cursor + 3) gaps.push(`Free ${formatDate(fromAbsLocal(cursor))} to ${formatDate(fromAbsLocal(block.start - 1))}`);
    cursor = Math.max(cursor, block.end + 1);
  }
  if (horizon - cursor >= 4) gaps.push(`Free ${formatDate(fromAbsLocal(cursor))} onward`);
  return (
    <div className="space-y-3">
      <Card>
        <h2 className="font-black tracking-tight text-xl">Open gaps</h2>
        {gaps.length ? <ul className="mt-2 list-disc pl-5 text-sm">{gaps.map((gap) => <li key={gap}>{gap}</li>)}</ul> : <p className="text-sm text-muted">Booked solid for the next stretch.</p>}
      </Card>
      {rows.map(({ project, phase }) => (
        <Card key={project.id}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Link href={`/projects/${project.id}`} className="font-medium hover:text-accent">{project.title}</Link>
            <StatusBadge status={phase.status === "AVAILABLE" ? "AVAILABLE" : phase.status} />
          </div>
          <p className="text-sm text-muted">{project.kind === "film" ? "Film" : project.format} · {project.clientDirector?.personId === personId ? `Directing. ${phase.label}` : project.cast.some((member) => member.personId === personId) ? phase.label : <Link href="/offers" className="font-semibold underline">Offer waiting for your answer</Link>}</p>
          <p className="text-sm">Prep {formatDate(project.prepStart)} · Shoot {formatDate(project.shootStart)} · {project.kind === "film" ? "Release" : "Premiere"} {formatDate(project.release)}</p>
          {project.clientDirector?.personId === personId ? ((pull) => (
            <p className="text-sm">Directing fee <strong>{money(project.clientDirector.fee)}</strong>{pull?.contract ? `, your ${pull!.contract!.commission}% is ${money(Math.round(project.clientDirector.fee * pull!.contract!.commission / 100))}${project.clientDirector.paid ? " (paid)" : " (paid when the shoot starts)"}` : ""}{project.clientDirector.points ? ` · ${project.clientDirector.points}% of the gross as points` : ""}</p>
          ))(state.clients.find((row) => row.personId === personId)) : null}
          {project.cast.filter((member) => member.personId === personId).slice(0, 1).map((member) => <p key={member.personId} className="text-xs text-muted">{member.role} as {member.character}</p>)}
          {(project.cast.find((member) => member.personId === personId)?.blocks ?? []).map((block, index) => (
            <p key={index} className="text-xs text-muted">Block {formatDate(block.start)} · {block.weeks} weeks · {block.episodes} episodes</p>
          ))}
          {phase.status !== "AVAILABLE" ? <Progress value={phase.progress} /> : null}
        </Card>
      ))}
      {rows.length === 0 ? <p className="text-sm text-muted">No game credits yet. Real credits are on the credits tab.</p> : null}
    </div>
  );
}

function fromAbsLocal(n: number): { year: number; week: number } {
  return { year: Math.floor(n / 52), week: (n % 52) + 1 };
}

function Verdicts({ client }: { client: GameState["clients"][number] | undefined }) {
  if (!client || client.verdicts.length === 0) return <p className="text-sm text-muted">No verdicts yet. They write one when a shoot wraps, and another after release.</p>;
  return (
    <ul className="space-y-3">
      {client.verdicts.map((verdict) => (
        <li key={verdict.id}>
          <Card>
            <div className="flex items-baseline justify-between gap-3">
              <h2 className="font-black tracking-tight text-xl">{verdict.projectTitle}</h2>
              <span className="text-sm">{verdict.label} · {"★".repeat(verdict.stars)}{"☆".repeat(5 - verdict.stars)}</span>
            </div>
            <p className="mt-2 text-sm">{verdict.text}</p>
            <p className="mt-1 text-xs text-muted">{verdict.phase} · {formatDate(verdict.when)}</p>
          </Card>
        </li>
      ))}
    </ul>
  );
}

function Career({ card, state, personId, directorOnly, directs }: { card: Client; state: GameState; personId: number; directorOnly: boolean; directs: boolean }) {
  return (
    <div className="space-y-8">
      {directorOnly ? null : (
        <section>
          <SectionTitle>Jobs and results</SectionTitle>
          <JobsTable jobs={jobRecords(state, personId)} franchises={franchiseRecords(state, personId)} />
        </section>
      )}
      {directs ? (
        <section>
          <SectionTitle>Directed in this game</SectionTitle>
          <DirectedTable films={directedFilms(state, personId)} />
          <DirectorFranchises franchises={directorFranchises(state, personId)} />
          {card.directingCredits?.length ? <p className="mt-2 text-sm">Own directing projects: {card.directingCredits.map((credit) => `${credit.title}, ${credit.year} (${credit.result})`).join("; ")}</p> : null}
        </section>
      ) : null}
      <section>
        <SectionTitle>Before the game</SectionTitle>
        <p className="pt-2 text-xs text-muted">Real credits from TMDB.</p>
        <div className="grid gap-x-8 md:grid-cols-2">
          <RealCredits title="Films" credits={card.realCredits.filter((credit) => credit.mediaType !== "tv")} />
          <RealCredits title="TV shows" credits={card.realCredits.filter((credit) => credit.mediaType === "tv")} />
        </div>
      </section>
    </div>
  );
}

function RealCredits({ title, credits }: { title: string; credits: Client["realCredits"] }) {
  return (
    <div>
      <h3 className="mt-3 text-lg font-black tracking-tight">{title}</h3>
      <ul className="divide-y divide-line text-sm">
        {credits.map((credit) => (
          <li key={`${credit.title}${credit.year}`} className="flex justify-between gap-3 py-1.5">
            <span>{credit.year} · {credit.title}{credit.character ? ` as ${credit.character}` : ""}</span>
            <Explain tip="TMDB vote average on that title.">{credit.rating.toFixed(1)}</Explain>
          </li>
        ))}
        {credits.length === 0 ? <li className="py-1.5 text-muted">No cached credits.</li> : null}
      </ul>
    </div>
  );
}

function Contract({ client, personId, date }: { client: GameState["clients"][number] | undefined; personId: number; date: { year: number; week: number } }) {
  if (!client || client.agency !== "player" || !client.contract) {
    return (
      <div>
        <p className="mb-3 text-sm text-muted">{client?.agency === "unsigned" ? "The old deal lapsed. Their file is still here." : "No representation deal on file."}</p>
        <Unsigned personId={personId} name={client?.name ?? "This actor"} />
      </div>
    );
  }
  const end = contractEnd(client);
  return (
    <Card>
      <p>{client.contract.commission}% commission · {client.contract.termYears} years · {client.contract.exclusive ? "Exclusive" : "Non-exclusive"} · {client.contract.exitClause ? "Exit clause" : "No exit clause"}</p>
      <p className="text-sm text-muted">Started {formatDate(client.contract.start)}. Ends {end ? formatDate(end) : "—"}. Today is {formatDate(date)}.</p>
      <form action={renewAction} className="mt-4 flex flex-wrap items-end gap-3 text-sm">
        <input type="hidden" name="personId" value={personId} />
        <label>% <input name="commission" type="number" min={5} max={20} defaultValue={client.contract.commission} className="w-16 border border-line px-2 py-1" /></label>
        <label>Years <input name="years" type="number" min={1} max={5} defaultValue={client.contract.termYears} className="w-16 border border-line px-2 py-1" /></label>
        <label className="flex items-center gap-1"><input type="checkbox" name="exclusive" defaultChecked={client.contract.exclusive} /> Exclusive</label>
        <label className="flex items-center gap-1"><input type="checkbox" name="exitClause" defaultChecked={client.contract.exitClause} /> Exit clause</label>
        <button className={buttonClass()}>Renew</button>
      </form>
      <form action={releaseAction} className="mt-3">
        <input type="hidden" name="personId" value={personId} />
        <button className={buttonClass("danger")}>Release them</button>
      </form>
    </Card>
  );
}

function Awards({ client }: { client: GameState["clients"][number] | undefined }) {
  if (!client || client.awards.length === 0) return <p className="text-sm text-muted">No nominations yet. It takes strong work; late-year releases and campaigns help a little.</p>;
  return (
    <ul className="space-y-2 text-sm">
      {[...client.awards]
        .sort((a, b) => Number(b.result === "won") - Number(a.result === "won") || LEVEL_RANK[a.level ?? levelOf(a.ceremony)] - LEVEL_RANK[b.level ?? levelOf(b.ceremony)] || b.year - a.year)
        .map((award, index) => {
          const level = award.level ?? levelOf(award.ceremony);
          const won = award.result === "won";
          return (
            <li key={`${award.ceremony}${award.year}${index}`} className={`rounded-[14px] border px-4 py-3 ${won && level === "top" ? "border-pop bg-alert text-base" : won ? "border-brand bg-wash" : "border-line bg-white"}`}>
              <span className={won ? "font-black" : "font-medium"}>{won ? "Won" : "Nominated"}</span> {award.category} · {award.ceremony} {award.year} · {award.projectTitle}
              <span className="ml-2 text-xs text-muted">{LEVEL_NAMES[level]}</span>
            </li>
          );
        })}
    </ul>
  );
}

