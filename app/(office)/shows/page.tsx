"use client";

import Link from "next/link";
import { redirect } from "next/navigation";
import { useState } from "react";
import { Empty, PageHeader, Panel, Pill, buttonClass } from "@/components/ui";
import { showDevelopAction } from "@/lib/local/actions";
import { DEVELOPMENT_FEE, SHOW_FORMATS, SHOW_TIERS, showTitle } from "@/engine";
import { GENRES } from "@/engine/constants";
import type { OwnShow } from "@/engine/types";
import { money } from "@/lib/format";
import { useActive, useQuery } from "@/lib/local/provider";

const STAGE: Record<OwnShow["stage"], { label: string; tone: "good" | "warn" | "bad" | "teal" }> = {
  development: { label: "Writing", tone: "teal" },
  pilot: { label: "Pilot shooting", tone: "warn" },
  pitch: { label: "With the networks", tone: "warn" },
  passed: { label: "Passed on", tone: "bad" },
  running: { label: "On the air", tone: "good" },
  ended: { label: "Ended", tone: "teal" },
};

export default function ShowsPage() {
  const query = useQuery() as { notice?: string; error?: string };
  const active = useActive();
  if (!active) redirect("/");
  const state = active.state;
  const shows = state.ownShows ?? [];
  const [format, setFormat] = useState<string>("ongoing_drama");
  const [tier, setTier] = useState<string>("standard");
  const [genre, setGenre] = useState<string>("Drama");
  return (
    <main>
      <PageHeader title="Your TV shows" lede="Write a show, shoot a pilot, and pitch it to the networks. If one orders it, you make seasons, and the money comes from the network, the ads and, if it runs, the streaming sales." />
      {query.notice ? <p className="mb-3 rounded-[10px] bg-wash px-3 py-2 text-sm">{query.notice}</p> : null}
      {query.error ? <p className="mb-3 rounded-[10px] bg-alert px-3 py-2 text-sm" role="alert">{query.error}</p> : null}
      <Panel title="Start a new show" aside={<span className="text-muted">Development costs {money(DEVELOPMENT_FEE)}</span>}>
        <form action={showDevelopAction} className="space-y-4">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {SHOW_FORMATS.map((row) => (
              <label key={row.format} className="block cursor-pointer rounded-[12px] border-2 border-line p-3 text-sm has-[:checked]:border-brand has-[:checked]:bg-wash">
                <span className="flex items-center gap-2 font-bold"><input type="radio" name="format" value={row.format} checked={format === row.format} onChange={() => setFormat(row.format)} />{row.name}</span>
                <span className="mt-1 block text-muted">{row.blurb}</span>
              </label>
            ))}
          </div>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            {(Object.keys(SHOW_TIERS) as (keyof typeof SHOW_TIERS)[]).map((key) => (
              <label key={key} className="block cursor-pointer rounded-[12px] border-2 border-line p-3 text-sm has-[:checked]:border-brand has-[:checked]:bg-wash">
                <span className="flex items-center gap-2 font-bold"><input type="radio" name="tier" value={key} checked={tier === key} onChange={() => setTier(key)} />{SHOW_TIERS[key].name}</span>
                <span className="mt-1 block tabular-nums">From {money(SHOW_TIERS[key].base)} an episode, before cast</span>
                <span className="mt-1 block text-muted">{SHOW_TIERS[key].blurb}</span>
              </label>
            ))}
          </div>
          <label className="block max-w-xs text-sm font-semibold">Genre
            <select name="genre" value={genre} onChange={(e) => setGenre(e.target.value)} className="mt-1 block min-h-11 w-full rounded-[10px] border border-line bg-white px-3 font-normal">
              {GENRES.map((g) => <option key={g}>{g}</option>)}
            </select>
          </label>
          <button type="submit" className={buttonClass()}>Start development</button>
        </form>
      </Panel>
      <h2 className="mb-3 mt-8 text-lg font-bold tracking-tight text-ink">Your shows</h2>
      {shows.length === 0 ? <Empty title="No shows yet" body="Start one above. You will need a signed client or two to star in it." /> : (
        <ul className="space-y-3">
          {shows.map((show) => {
            const project = state.projects.find((row) => row.id === show.projectId);
            const net = show.totals.licence + show.totals.ads + show.totals.sales - show.totals.spent;
            return (
              <li key={show.id} className="flex flex-wrap items-center justify-between gap-2 rounded-[14px] border border-line bg-white p-4">
                <div>
                  <Link href={`/shows/${show.id}`} className="text-base font-bold text-ink hover:text-accent">{showTitle(show)}</Link>
                  <p className="text-sm text-muted">{show.genre}, {SHOW_FORMATS.find((row) => row.format === show.format)?.name}{project ? `, ${project.network}, ${project.seasons.length} ${project.seasons.length === 1 ? "season" : "seasons"}` : ""}</p>
                </div>
                <div className="flex items-center gap-3">
                  {show.projectId ? <span className={`text-sm font-semibold tabular-nums ${net < 0 ? "text-accent" : "text-ink"}`}>{net < 0 ? "-" : ""}{money(Math.abs(net))} so far</span> : null}
                  <Pill tone={STAGE[show.stage].tone}>{STAGE[show.stage].label}</Pill>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
