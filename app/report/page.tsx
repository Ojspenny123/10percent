"use client";

import { useState } from "react";
import { buttonClass } from "@/components/ui";
import { clearTrail, readTrail, summariseTrail } from "@/lib/trail";
import { APP_COMMIT, APP_VERSION } from "@/lib/version";
import { useActive } from "@/lib/local/provider";

const CATEGORIES = ["Something broke or crashed", "A save went wrong", "Numbers look wrong", "Hard to use or read", "Something else"];

export default function ReportPage() {
  const active = useActive();
  const [category, setCategory] = useState(CATEGORIES[0]!);
  const [text, setText] = useState("");
  const [share, setShare] = useState(false);
  const [report, setReport] = useState("");
  const [copied, setCopied] = useState(false);

  function build() {
    const lines = [`Category: ${category}`, `What happened: ${text.trim() || "(not written)"}`];
    if (share) {
      const trail = readTrail();
      lines.push(
        `Build: v${APP_VERSION} ${APP_COMMIT}`,
        `Week: ${active ? `${active.state.date.year} week ${active.state.date.week}` : "no career open"}`,
        `Save version: ${active ? active.saveVersion : "n/a"}`,
        `Recent events: ${JSON.stringify(summariseTrail(trail))}`,
        `Last events: ${trail.slice(-10).map((row) => `${row.at.slice(11, 19)} ${row.name}${row.detail ? ` (${row.detail})` : ""}`).join("; ") || "none"}`,
      );
    } else lines.push("Diagnostics: not included");
    setReport(lines.join("\n"));
    setCopied(false);
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(report);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  }

  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-bold">Report a problem</h1>
      <p className="mt-2 text-sm text-muted">This makes a short note you can copy and send to whoever looks after the game. Nothing is sent from here.</p>
      <div className="mt-6 space-y-4">
        <label className="block text-sm font-semibold">What kind of problem?
          <select value={category} onChange={(e) => setCategory(e.target.value)} className="mt-1 block min-h-11 w-full rounded-[10px] border border-line bg-white px-3">
            {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
          </select>
        </label>
        <label className="block text-sm font-semibold">What happened? (optional)
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={4} className="mt-1 block w-full rounded-[10px] border border-line bg-white p-3 font-normal" />
        </label>
        <label className="flex items-start gap-3 text-sm">
          <input type="checkbox" checked={share} onChange={(e) => setShare(e.target.checked)} className="mt-1 h-5 w-5" />
          <span>Include technical details: game version, current week, save version and the last few things the game did on this device. No names, no cash and no save contents.</span>
        </label>
        <div className="flex flex-wrap gap-3">
          <button type="button" onClick={build} className={buttonClass()}>Make the note</button>
          <button type="button" onClick={() => { clearTrail(); setReport(""); }} className={buttonClass("secondary")}>Clear the local event list</button>
        </div>
      </div>
      {report ? (
        <section className="mt-6">
          <pre className="whitespace-pre-wrap rounded-[12px] border border-line bg-wash p-4 text-sm">{report}</pre>
          <button type="button" onClick={copy} className={`${buttonClass("secondary")} mt-3`}>{copied ? "Copied" : "Copy the note"}</button>
          <p className="mt-2 text-sm text-muted">Copying does not send it. Paste it into a message to the person who looks after the game.</p>
        </section>
      ) : null}
    </main>
  );
}
