"use client";

import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Crumb } from "@/components/nav";
import { Panel, PageHeader, Pill, buttonClass } from "@/components/ui";
import { contractEndOf, ensureWriters, formatDate, writerNeeds, writerRate } from "@/engine";
import { money } from "@/lib/format";
import { releaseWriterAction, signWriterAction } from "@/lib/local/actions";
import { useActive, useQuery, useRouteParams } from "@/lib/local/provider";

export default function WriterPage() {
  const { id } = useRouteParams<{ id: string }>();
  const active = useActive();
  const query = useQuery() as { notice?: string; error?: string };
  if (!active) redirect("/");
  const { state } = active;
  const writer = ensureWriters(structuredClone(state)).find((row) => row.id === Number(id));
  if (!writer) notFound();
  const mine = writer.agency === "player";
  const upcoming = state.projects.filter((project) => project.writerId === writer.id && !project.cancelled && !project.ended);
  const need = writerNeeds(writer);
  const end = contractEndOf(writer);
  const age = state.date.year - Number(writer.birthday.slice(0, 4));
  return (
    <main>
      <Crumb label={writer.name} />
      <PageHeader title={writer.name} lede={`Writer · Age ${age} · ${writer.nationality} · ${writer.genres.join(", ")}`} />
      {query.notice ? <p className="mb-3 rounded-[10px] bg-wash px-3 py-2 text-sm">{query.notice}</p> : null}
      {query.error ? <p className="mb-3 rounded-[10px] bg-alert px-3 py-2 text-sm">{query.error}</p> : null}
      <div className="grid gap-4 lg:grid-cols-[2fr_3fr]">
        <Panel title="The writer" aside={mine ? <Pill tone="good">Your client</Pill> : <Pill tone="teal">Unsigned</Pill>}>
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div className="rounded-[10px] bg-wash p-3"><p className="text-muted">Craft</p><p className="text-2xl font-bold">{writer.craft}</p></div>
            <div className="rounded-[10px] bg-wash p-3"><p className="text-muted">Pull</p><p className="text-2xl font-bold">{writer.pull}</p></div>
          </div>
          <p className="mt-3 text-sm text-muted">Craft lifts the script on every film they write. Pull is how much their name sells.</p>
          <p className="mt-2 text-sm">Fee on a mid film <strong>{money(writerRate("mid", writer.craft))}</strong>, on a studio film <strong>{money(writerRate("studio", writer.craft))}</strong>.</p>
          {mine && writer.contract ? (
            <>
              <p className="mt-3 text-sm">Your commission <strong>{writer.contract.commission}%</strong>{end ? `, until ${formatDate(end)}` : ""}. Loyalty {writer.loyalty}.</p>
              <form action={releaseWriterAction} className="mt-3">
                <input type="hidden" name="writerId" value={writer.id} />
                <button className={buttonClass("secondary")}>Let them go</button>
              </form>
            </>
          ) : (
            <form action={signWriterAction} className="mt-3 flex flex-wrap items-end gap-2 text-sm">
              <input type="hidden" name="writerId" value={writer.id} />
              <label>Commission<select name="commission" defaultValue="10" className="ml-1 border border-line px-2 py-1">{[8, 10, 12, 15].map((n) => <option key={n} value={n}>{n}%</option>)}</select></label>
              <label>Years<select name="years" defaultValue="2" className="ml-1 border border-line px-2 py-1">{[1, 2, 3, 5].map((n) => <option key={n} value={n}>{n}</option>)}</select></label>
              <button className={buttonClass()} disabled={state.agency.reputation < need}>Sign</button>
              {state.agency.reputation < need ? <span className="text-muted">Wants agency reputation {need}. Yours is {state.agency.reputation}.</span> : null}
            </form>
          )}
        </Panel>
        <Panel title="Credits">
          {upcoming.length ? (
            <ul className="mb-2 text-sm">
              {upcoming.map((project) => <li key={project.id} className="border-t border-line py-1.5 first:border-t-0"><Link href={`/projects/${project.id}`} className="font-semibold hover:text-accent">{project.title}</Link> <span className="text-muted">· coming {formatDate(project.release)}</span></li>)}
            </ul>
          ) : null}
          {writer.credits.length === 0 && upcoming.length === 0 ? <p className="text-sm text-muted">Nothing in this game yet.</p> : null}
          <ul className="text-sm">
            {[...writer.credits].reverse().map((credit) => (
              <li key={credit.projectId} className="flex flex-wrap justify-between gap-2 border-t border-line py-1.5 first:border-t-0">
                <span><Link href={`/projects/${credit.projectId}`} className="font-semibold hover:text-accent">{credit.title}</Link> <span className="text-muted">· {credit.year}</span></span>
                <span className="tabular-nums text-muted">{credit.critic != null ? `Critics ${credit.critic}` : ""}{credit.gross ? ` · ${money(credit.gross)}` : ""}</span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </main>
  );
}
