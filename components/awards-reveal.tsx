"use client";

import { useState } from "react";
import { buttonClass } from "@/components/ui";
import type { Ceremony } from "@/lib/ceremony";

/**
 * The ceremony as a text show: the carpet, then one envelope at a time, then the winners.
 * `leave` is the form or link that ends the night, rendered under the winners.
 */
export function AwardsReveal({ ceremony, leave }: { ceremony: Ceremony; leave: React.ReactNode }) {
  const { opening, scenes } = ceremony;
  const [at, setAt] = useState(-1);
  const [open, setOpen] = useState(false);
  const skip = (
    <button type="button" className="text-sm font-semibold underline underline-offset-4" onClick={() => setAt(scenes.length)}>
      Skip to the winners
    </button>
  );

  if (at < 0) {
    return (
      <section className="mt-4 border-t-[6px] border-pop bg-brand p-5 text-white">
        {opening.map((line) => <p key={line} className="mb-3 text-lg">{line}</p>)}
        <div className="flex flex-wrap items-center gap-4">
          <button type="button" className="bg-white px-5 py-3 text-sm font-black text-brand-dark" onClick={() => setAt(0)}>Take your seat</button>
          {skip}
        </div>
      </section>
    );
  }

  if (at >= scenes.length) {
    return (
      <section className="mt-4">
        <h2 className="text-2xl font-black tracking-tight">The winners</h2>
        <ul className="mt-3 divide-y divide-line text-sm">
          {scenes.map((scene) => {
            const winner = scene.nominees[scene.winnerIndex]!;
            return (
              <li key={scene.id} className={`py-2 ${winner.yours ? "border-l-4 border-pop bg-alert px-2" : ""}`}>
                <span className="text-muted">{scene.category}: </span>
                <strong>{winner.name}</strong>{winner.title ? `, ${winner.title}` : ""}
                {winner.yours ? <span className="ml-2 font-black text-accent">Yours</span> : null}
              </li>
            );
          })}
        </ul>
        <div className="mt-4 flex flex-wrap items-center gap-4">
          {leave}
          <button type="button" className={buttonClass("secondary")} onClick={() => { setAt(-1); setOpen(false); }}>Watch again</button>
        </div>
      </section>
    );
  }

  const scene = scenes[at]!;
  return (
    <section className="mt-4 border-t-[6px] border-pop bg-brand p-5 text-white">
      <p className="text-sm">{scene.prize}. Award {at + 1} of {scenes.length}</p>
      <h2 className="text-3xl font-black leading-tight tracking-tighter !text-white">{scene.category}</h2>
      <p className="mt-2 text-white/80">{scene.intro}</p>
      <ul className="mt-4 space-y-2">
        {scene.nominees.map((nominee, index) => {
          const won = open && index === scene.winnerIndex;
          return (
            <li key={nominee.key} className={`px-3 py-2 ${won ? "bg-white text-ink" : open ? "opacity-60" : "border border-white/40"}`}>
              <strong className={won ? "text-2xl font-black tracking-tight" : ""}>{nominee.name}</strong>
              <span className="block text-sm">{nominee.title}{nominee.yours ? " (yours)" : ""}</span>
            </li>
          );
        })}
      </ul>
      <div aria-live="polite" className="mt-3 min-h-12">
        {open ? <><p className="font-semibold">{scene.outcome}</p>{scene.reaction ? <p className="mt-1">{scene.reaction}</p> : null}</> : null}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-4">
        <button
          type="button"
          className="bg-white px-5 py-3 text-sm font-black text-brand-dark"
          onClick={() => {
            if (!open) setOpen(true);
            else { setAt(at + 1); setOpen(false); }
          }}
        >
          {!open ? "Open the envelope" : at + 1 === scenes.length ? "See all winners" : "Next award"}
        </button>
        {skip}
      </div>
    </section>
  );
}
