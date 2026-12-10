"use client";

import Link from "next/link";
import { useState } from "react";
import { buttonClass } from "@/components/ui";

export type Envelope = {
  id: string;
  category: string;
  winnerIndex: number;
  nominees: { key: string; name: string; title: string; yours: boolean }[];
};

/** One category at a time: read the nominees, then open the envelope. */
export function AwardsReveal({ envelopes }: { envelopes: Envelope[] }) {
  const [at, setAt] = useState(0);
  const [open, setOpen] = useState(false);
  const done = at >= envelopes.length;
  if (done) {
    return (
      <section className="mt-4">
        <h2 className="text-2xl font-black tracking-tight">That is the night</h2>
        <ul className="mt-3 divide-y divide-line text-sm">
          {envelopes.map((envelope) => {
            const winner = envelope.nominees[envelope.winnerIndex];
            return (
              <li key={envelope.id} className={`py-2 ${winner?.yours ? "bg-alert px-2" : ""}`}>
                <span className="text-muted">{envelope.category}: </span>
                <strong>{winner?.name}</strong>{winner && winner.title !== winner.name ? `, ${winner.title}` : ""}
              </li>
            );
          })}
        </ul>
        <button type="button" className={`${buttonClass("secondary")} mt-4`} onClick={() => { setAt(0); setOpen(false); }}>Watch again</button>
        <Link href="/awards" className="ml-4 text-sm font-semibold underline">All awards</Link>
      </section>
    );
  }
  const envelope = envelopes[at]!;
  const winner = envelope.nominees[envelope.winnerIndex];
  return (
    <section className="mt-4 border-t-[6px] border-pop bg-brand p-5 text-white">
      <p className="text-sm">Award {at + 1} of {envelopes.length}</p>
      <h2 className="text-3xl font-black leading-tight tracking-tighter !text-white">{envelope.category}</h2>
      <ul className="mt-4 space-y-2">
        {envelope.nominees.map((nominee, index) => {
          const won = open && index === envelope.winnerIndex;
          return (
            <li key={nominee.key} className={`px-3 py-2 ${won ? "bg-white text-ink" : open ? "opacity-60" : "border border-white/40"}`}>
              <strong className={won ? "text-2xl font-black tracking-tight" : ""}>{nominee.name}</strong>
              <span className="block text-sm">{nominee.title === nominee.name ? "" : nominee.title}{nominee.yours ? " (your client)" : ""}</span>
            </li>
          );
        })}
      </ul>
      <p aria-live="polite" className="mt-3 min-h-6 font-semibold">{open ? (winner?.yours ? `${winner.name} wins. That is your client.` : `${winner?.name} wins.`) : ""}</p>
      <button
        type="button"
        className="mt-2 bg-white px-5 py-3 text-sm font-black text-brand-dark"
        onClick={() => {
          if (!open) setOpen(true);
          else { setAt(at + 1); setOpen(false); }
        }}
      >
        {!open ? "Open the envelope" : at + 1 === envelopes.length ? "See all winners" : "Next award"}
      </button>
    </section>
  );
}
