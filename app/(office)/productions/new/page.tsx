import { redirect } from "next/navigation";
import { developAction } from "@/lib/actions";
import { PageHeader, buttonClass } from "@/components/ui";
import { absWeek, actorBusy, clashAt, formatDate, fromAbs } from "@/engine";
import { GENRES } from "@/engine/constants";
import { readSlot } from "@/lib/game";

export const dynamic = "force-dynamic";

export default async function NewProductionPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const active = await readSlot();
  if (!active) redirect("/");
  const diaries = active.state.clients.filter((client) => client.agency === "player" && client.contract).map((client) => actorBusy(active.state, client.personId));
  return (
    <main>
      <PageHeader title="Develop" lede="Three fictional concepts come back for $8,000. The hook score stays hidden until a test screening or the release." />
      {query.notice ? <p className="mb-3 bg-wash px-3 py-2 text-sm">{query.notice}</p> : null}
      {query.error ? <p className="mb-3 bg-alert px-3 py-2 text-sm">{query.error}</p> : null}
      <form action={developAction} className="max-w-xl space-y-4 border border-line bg-white p-5">
        <label className="block text-sm">Genre
          <select name="genre" className="mt-1 w-full border border-line px-3 py-2">
            {GENRES.map((genre) => <option key={genre}>{genre}</option>)}
          </select>
        </label>
        <label className="block text-sm">Budget tier
          <select name="tier" className="mt-1 w-full border border-line px-3 py-2" defaultValue="micro-indie">
            <option value="micro-indie">Micro, under $500K</option>
            <option value="indie">Low, $500K to $8M</option>
            <option value="mid">Mid</option>
            <option value="studio">Studio</option>
            <option value="tentpole">Tentpole</option>
          </select>
        </label>
        <label className="block text-sm">Shoot starts
          <select name="shootInWeeks" className="mt-1 w-full border border-line px-3 py-2" defaultValue="10">
            {[6, 10, 14, 18, 22, 26, 30, 36, 42, 48, 56, 64, 78].map((weeks) => {
              const start = absWeek(active.state.date) + weeks;
              const free = diaries.filter((busy) => !clashAt(busy, start, 6)).length;
              return <option key={weeks} value={weeks}>{formatDate(fromAbs(start))}{diaries.length ? ` (${free} of ${diaries.length} clients free)` : ""}</option>;
            })}
          </select>
          <span className="mt-1 block text-xs text-muted">You can move the dates later while you cast it.</span>
        </label>
        <label className="block text-sm">Shoot length
          <select name="shootWeeks" className="mt-1 w-full border border-line px-3 py-2" defaultValue="5">
            <option value="4">4 weeks</option>
            <option value="6">6 weeks</option>
            <option value="8">8 weeks</option>
            <option value="12">12 weeks</option>
          </select>
        </label>
        <button className={buttonClass()}>Pay $8K and read the pages</button>
      </form>
    </main>
  );
}
