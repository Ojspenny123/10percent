"use client";

import { redirect, useRouter } from "next/navigation";
import { useState } from "react";
import { Wizard, type WizardStep } from "@/components/wizard";
import { developAction } from "@/lib/local/actions";
import { PageHeader, buttonClass } from "@/components/ui";
import { absWeek, actorBusy, clashAt, formatDate, fromAbs, tierLock } from "@/engine";
import { BUDGETS, GENRES } from "@/engine/constants";
import type { BudgetTier } from "@/engine/types";
import { money } from "@/lib/format";
import { useQuery, useActive } from "@/lib/local/provider";

const SIZES: { tier: BudgetTier; name: string; blurb: string }[] = [
  { tier: "micro-indie", name: "Micro", blurb: "Cheap to make. A good horror can pay back many times over." },
  { tier: "indie", name: "Low budget", blurb: "Room for a known name. Awards territory." },
  { tier: "mid", name: "Mid budget", blurb: "Real stars. Studios will partner from here up." },
  { tier: "studio", name: "Studio picture", blurb: "Big cast, big marketing, big swings." },
  { tier: "tentpole", name: "Blockbuster", blurb: "Hundreds of millions in, billions possible. The one franchises are made of." },
];

export default function NewProductionPage() {
  const query = useQuery() as { notice?: string; error?: string };
  const active = useActive();
  if (!active) redirect("/");
  const router = useRouter();
  const [fresh] = useState(() => `new-film-${Math.random().toString(36).slice(2)}`);
  const [tier, setTier] = useState<BudgetTier>("micro-indie");
  const [genre, setGenre] = useState<string>(GENRES[0] as string);
  const [when, setWhen] = useState(14);
  const [length, setLength] = useState(8);
  const state = active.state;
  const diaries = state.clients.filter((client) => client.agency === "player" && client.contract).map((client) => actorBusy(state, client.personId));
  const best = [...SIZES].reverse().find((size) => !tierLock(state, size.tier))!.tier;
  const chosen = SIZES.find((size) => size.tier === tier)!;
  const start = absWeek(state.date) + when;
  const startsAt = formatDate(fromAbs(start));
  const steps: WizardStep[] = [
    {
      id: "size",
      label: "How big",
      done: !tierLock(state, tier),
      block: tierLock(state, tier) ?? undefined,
      node: (
        <fieldset>
          <legend className="text-lg font-black">How big is the film?</legend>
          <p className="mt-1 text-sm text-muted">Bigger films cost more and need bigger names. Everything is paid for in the last step.</p>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {SIZES.map((size) => {
              const locked = tierLock(state, size.tier);
              return (
                <label key={size.tier} className={`block border-2 p-3 text-sm ${locked ? "border-line bg-wash text-muted" : "cursor-pointer border-line has-[:checked]:border-brand has-[:checked]:bg-wash"}`}>
                  <span className="flex items-center gap-2 font-black">
                    <input type="radio" name="tier" value={size.tier} disabled={Boolean(locked)} checked={tier === size.tier} onChange={() => setTier(size.tier)} />
                    {size.name}
                  </span>
                  <span className="mt-1 block tabular-nums">{money(BUDGETS[size.tier].min)} to {money(BUDGETS[size.tier].max)}</span>
                  <span className="mt-1 block">{locked ?? size.blurb}</span>
                </label>
              );
            })}
          </div>
          {tier === best ? null : <p className="mt-3 text-xs text-muted">The biggest you can make right now is {SIZES.find((size) => size.tier === best)!.name.toLowerCase()}.</p>}
        </fieldset>
      ),
    },
    {
      id: "genre",
      label: "Genre",
      done: true,
      node: (
        <div>
          <h3 className="text-lg font-black">What kind of film?</h3>
          <p className="mt-1 text-sm text-muted">Horror and thrillers are cheap to sell. Dramas win awards. Action and family films sell merchandise.</p>
          <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-4">
            {GENRES.map((name) => (
              <label key={name} className="cursor-pointer border-2 border-line px-3 py-2 text-sm has-[:checked]:border-brand has-[:checked]:bg-wash">
                <input type="radio" name="genre" value={name} className="mr-2" checked={genre === name} onChange={() => setGenre(name)} />{name}
              </label>
            ))}
          </div>
        </div>
      ),
    },
    {
      id: "dates",
      label: "Dates",
      done: true,
      node: (
        <div className="grid max-w-3xl gap-4 sm:grid-cols-2">
          <label className="block text-sm font-semibold">Shoot starts
            <select name="shootInWeeks" value={when} onChange={(event) => setWhen(Number(event.target.value))} className="mt-1 block w-full border border-line bg-white px-3 py-2 font-normal">
              {[6, 10, 14, 18, 22, 26, 30, 36, 42, 48, 56, 64, 78].map((weeks) => {
                const from = absWeek(state.date) + weeks;
                const free = diaries.filter((busy) => !clashAt(busy, from, 6)).length;
                return <option key={weeks} value={weeks}>{formatDate(fromAbs(from))}{diaries.length ? ` (${free} of ${diaries.length} clients free)` : ""}</option>;
              })}
            </select>
          </label>
          <label className="block text-sm font-semibold">Shoot length
            <select name="shootWeeks" value={length} onChange={(event) => setLength(Number(event.target.value))} className="mt-1 block w-full border border-line bg-white px-3 py-2 font-normal">
              {[4, 6, 8, 12].map((weeks) => <option key={weeks} value={weeks}>{weeks} weeks</option>)}
            </select>
          </label>
          <p className="text-sm text-muted sm:col-span-2">Pick a start when your clients are free. You can move it later, for a fee once cast are attached.</p>
        </div>
      ),
    },
    {
      id: "pay",
      label: "Read scripts",
      done: false,
      node: (
        <div className="space-y-2 text-sm">
          <h3 className="text-lg font-black">Ready for scripts?</h3>
          <p>A {chosen.name.toLowerCase()} {genre.toLowerCase()}, shooting from {startsAt} for {length} weeks.</p>
          <p>Writers charge <strong>$8,000</strong> and bring back three scripts to choose from. Then you pick a director, cast it, choose how to pay for it and set the release.</p>
          <p className="text-muted">You have {money(state.agency.cash)} in cash. The $8,000 is the only money that leaves today.</p>
        </div>
      ),
    },
  ];
  return (
    <main>
      <PageHeader title="Start a new film" lede="Five short steps from idea to greenlight." />
      {query.notice ? <p className="mb-3 bg-wash px-3 py-2 text-sm">{query.notice}</p> : null}
      {query.error ? <p className="mb-3 bg-alert px-3 py-2 text-sm">{query.error}</p> : null}
      <form action={developAction}>
        <Wizard title="Start a new film" steps={steps} storeKey={fresh} start="size" keepMounted notice={query.notice} error={query.error} onClose={() => router.push("/productions")} finish={<button className={buttonClass()}>Pay $8K and read three scripts</button>} />
      </form>
    </main>
  );
}
