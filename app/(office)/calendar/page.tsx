import Link from "next/link";
import { redirect } from "next/navigation";
import { CalendarKey, Timeline } from "@/components/calendar";
import { InTheWorks } from "@/components/in-the-works";
import { PendingOffers } from "@/components/offer-actions";
import { Empty, FlashBanner, MoodDot, PageHeader, buttonClass } from "@/components/ui";
import { absWeek } from "@/engine/schedule";
import { clientGlance, monthHeadings } from "@/lib/calendar";
import { readSlot } from "@/lib/game";

export const dynamic = "force-dynamic";

const WEEKS = 26;

export default async function CalendarPage({ searchParams }: { searchParams: Promise<{ page?: string; notice?: string; error?: string; warn?: string }> }) {
  const query = await searchParams;
  const active = await readSlot();
  if (!active) redirect("/");
  const page = Math.min(19, Math.max(0, Math.floor(Number(query.page) || 0)));
  const today = absWeek(active.state.date);
  const from = today + page * WEEKS;
  const rows = active.state.clients
    .filter((client) => client.agency === "player")
    .map((client) => ({ client, glance: clientGlance(active.state, client.personId, from, WEEKS) }))
    .sort((a, b) => Number(b.glance.free) - Number(a.glance.free) || a.client.name.localeCompare(b.client.name));
  const free = rows.filter((row) => row.glance.free).length;
  const headings = monthHeadings(from, WEEKS);

  return (
    <main>
      <PageHeader title="Who is doing what" lede={rows.length ? `${rows.length - free} busy, ${free} free this week. Free clients are listed first.` : "Your clients' diaries, side by side."} />
      <FlashBanner notice={query.notice} error={query.error} warn={query.warn ? `${query.error ?? query.warn} Open Negotiate to confirm it.` : undefined} />
      {rows.length === 0 ? (
        <Empty title="Nobody on the books" body="Sign someone and their diary appears here." href="/talent" action="Search talent" />
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
            <CalendarKey />
            <div className="flex gap-2">
              {page > 0 ? <Link href={`/calendar?page=${page - 1}`} className={buttonClass("secondary")} scroll={false}>Earlier</Link> : null}
              <Link href={`/calendar?page=${page + 1}`} className={buttonClass("secondary")} scroll={false}>Later</Link>
            </div>
          </div>
          <div className="border-t border-brand">
            <div className="hidden py-1 text-xs text-muted md:grid md:grid-cols-[15rem_minmax(0,1fr)] md:gap-3" aria-hidden="true">
              <span />
              <Months headings={headings} />
            </div>
            <ul>
              {rows.map(({ client, glance }) => (
                <li key={client.personId} className="border-t border-line py-3 md:grid md:grid-cols-[15rem_minmax(0,1fr)] md:gap-3">
                  <div>
                    <div className="flex items-center justify-between gap-2">
                      <Link href={`/actors/${client.personId}?tab=calendar`} className="font-semibold hover:text-accent">{client.name}</Link>
                      <MoodDot mood={client.mood} />
                    </div>
                    <p className={`text-sm ${glance.free ? "font-semibold text-good" : ""}`}>{glance.now}</p>
                    {glance.next ? <p className="text-xs text-muted">{glance.next}</p> : null}
                  </div>
                  <div className="mt-2 min-w-0 md:mt-0">
                    <div className="text-xs text-muted md:hidden" aria-hidden="true"><Months headings={headings} /></div>
                    <Timeline weeks={glance.weeks} today={today} />
                    {glance.notes.length ? <p className="mt-1 text-xs text-muted">{glance.notes.join(" · ")}</p> : null}
                    <PendingOffers state={active.state} personId={client.personId} back="/calendar" />
                  </div>
                </li>
              ))}
            </ul>
          </div>
        </>
      )}
      <InTheWorks state={active.state} />
    </main>
  );
}

function Months({ headings }: { headings: { label: string; span: number }[] }) {
  return (
    <div className="grid gap-px" style={{ gridTemplateColumns: `repeat(${WEEKS}, minmax(0, 1fr))` }}>
      {headings.map((month, index) => (
        <span key={`${month.label}${index}`} style={{ gridColumn: `span ${month.span}` }} className="truncate border-l border-line pl-1">{month.label}</span>
      ))}
    </div>
  );
}
