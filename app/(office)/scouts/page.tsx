import Link from "next/link";
import { redirect } from "next/navigation";
import { FlashBanner, PageHeader, SectionTitle, buttonClass } from "@/components/ui";
import { SCOUT_PLACES, ageOn, formatDate, preferredGenres, seedStats } from "@/engine";
import { scoutAction } from "@/lib/actions";
import { money } from "@/lib/format";
import { readSlot } from "@/lib/game";

export const dynamic = "force-dynamic";

export default async function ScoutsPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const active = await readSlot();
  if (!active) redirect("/");
  const { state } = active;
  const away = state.scouts ?? [];
  const finds = (state.scoutFinds ?? []).flatMap((find) => {
    const person = (state.newcomers ?? []).find((row) => row.id === find.personId);
    return person ? [{ ...find, person }] : [];
  });
  return (
    <main>
      <PageHeader title="Scouts" lede="Send a scout out for six weeks to find unknowns nobody else has seen. You have two scouts." />
      <FlashBanner notice={query.notice} error={query.error} />
      <ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {SCOUT_PLACES.map((place) => {
          const trip = away.find((row) => row.place === place.id);
          return (
            <li key={place.id} className="flex flex-col border-t-2 border-brand bg-white p-3">
              <h2 className="font-black tracking-tight">{place.name}</h2>
              <p className="text-sm text-muted">{money(place.cost)} a trip</p>
              <div className="mt-3">
                {trip ? (
                  <p className="text-sm font-semibold">Scout back around {formatDate(trip.due)}</p>
                ) : (
                  <form action={scoutAction}>
                    <input type="hidden" name="place" value={place.id} />
                    <button className={buttonClass("secondary")} disabled={away.length >= 2}>Send a scout</button>
                  </form>
                )}
              </div>
            </li>
          );
        })}
      </ul>
      <section className="mt-8">
        <SectionTitle>What they found</SectionTitle>
        {finds.length === 0 ? <p className="py-3 text-sm text-muted">Nothing yet. Send a scout, then run the weeks.</p> : null}
        <ul className="divide-y divide-line">
          {finds.map(({ person, place, date }) => {
            const { stats } = seedStats(person);
            const signed = state.clients.find((client) => client.personId === person.id);
            return (
              <li key={person.id} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <Link href={`/actors/${person.id}`} className="font-black hover:text-accent">{person.name}</Link>
                  <p className="text-muted">{ageOn(person.birthday, state.date)}, {person.nationality}. {preferredGenres(person.genreMix).join(", ")}. Found in {place}, {formatDate(date)}.</p>
                </div>
                <p className="tabular-nums">Talent <strong>{signed?.stats.talent ?? stats.talent}</strong>, star power <strong>{signed?.stats.starPower ?? stats.starPower}</strong></p>
                {signed?.agency === "player" ? <span className="font-semibold text-good">Your client</span> : <Link href={`/talent?q=${encodeURIComponent(person.name)}&sign=${person.id}`} className={buttonClass()}>Sign</Link>}
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}
