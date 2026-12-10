import { redirect } from "next/navigation";
import { developAction } from "@/lib/actions";
import { PageHeader, buttonClass } from "@/components/ui";
import { absWeek, actorBusy, clashAt, formatDate, fromAbs, tierLock } from "@/engine";
import { BUDGETS, GENRES } from "@/engine/constants";
import type { BudgetTier } from "@/engine/types";
import { money } from "@/lib/format";
import { readSlot } from "@/lib/game";

export const dynamic = "force-dynamic";

const SIZES: { tier: BudgetTier; name: string; blurb: string }[] = [
  { tier: "micro-indie", name: "Micro", blurb: "Cheap to make. A good horror can pay back many times over." },
  { tier: "indie", name: "Low budget", blurb: "Room for a known name. Awards territory." },
  { tier: "mid", name: "Mid budget", blurb: "Real stars. Studios will partner from here up." },
  { tier: "studio", name: "Studio picture", blurb: "Big cast, big marketing, big swings." },
  { tier: "tentpole", name: "Blockbuster", blurb: "Hundreds of millions in, billions possible. The one franchises are made of." },
];

export default async function NewProductionPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const active = await readSlot();
  if (!active) redirect("/");
  const state = active.state;
  const diaries = state.clients.filter((client) => client.agency === "player" && client.contract).map((client) => actorBusy(state, client.personId));
  const best = [...SIZES].reverse().find((size) => !tierLock(state, size.tier))!.tier;
  return (
    <main>
      <PageHeader title="Start a new film" lede="Choose how big and what kind. $8,000 brings back three scripts to choose from." />
      {query.notice ? <p className="mb-3 bg-wash px-3 py-2 text-sm">{query.notice}</p> : null}
      {query.error ? <p className="mb-3 bg-alert px-3 py-2 text-sm">{query.error}</p> : null}
      <form action={developAction} className="space-y-6">
        <fieldset>
          <legend className="text-lg font-black">How big?</legend>
          <div className="mt-2 grid gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {SIZES.map((size) => {
              const locked = tierLock(state, size.tier);
              return (
                <label key={size.tier} className={`block border-2 p-3 text-sm ${locked ? "border-line bg-wash text-muted" : "cursor-pointer border-line has-[:checked]:border-brand has-[:checked]:bg-wash"}`}>
                  <span className="flex items-center gap-2 font-black">
                    <input type="radio" name="tier" value={size.tier} disabled={Boolean(locked)} defaultChecked={size.tier === best} />
                    {size.name}
                  </span>
                  <span className="mt-1 block tabular-nums">{money(BUDGETS[size.tier].min)} to {money(BUDGETS[size.tier].max)}</span>
                  <span className="mt-1 block">{locked ?? size.blurb}</span>
                </label>
              );
            })}
          </div>
        </fieldset>
        <div className="grid max-w-3xl gap-4 sm:grid-cols-3">
          <label className="block text-sm font-semibold">Genre
            <select name="genre" className="mt-1 block w-full border border-line bg-white px-3 py-2 font-normal">
              {GENRES.map((genre) => <option key={genre}>{genre}</option>)}
            </select>
          </label>
          <label className="block text-sm font-semibold">Shoot starts
            <select name="shootInWeeks" className="mt-1 block w-full border border-line bg-white px-3 py-2 font-normal" defaultValue="14">
              {[6, 10, 14, 18, 22, 26, 30, 36, 42, 48, 56, 64, 78].map((weeks) => {
                const start = absWeek(state.date) + weeks;
                const free = diaries.filter((busy) => !clashAt(busy, start, 6)).length;
                return <option key={weeks} value={weeks}>{formatDate(fromAbs(start))}{diaries.length ? ` (${free} of ${diaries.length} clients free)` : ""}</option>;
              })}
            </select>
          </label>
          <label className="block text-sm font-semibold">Shoot length
            <select name="shootWeeks" className="mt-1 block w-full border border-line bg-white px-3 py-2 font-normal" defaultValue="8">
              {[4, 6, 8, 12].map((weeks) => <option key={weeks} value={weeks}>{weeks} weeks</option>)}
            </select>
          </label>
        </div>
        <button className={buttonClass()}>Pay $8K and read three scripts</button>
      </form>
    </main>
  );
}
