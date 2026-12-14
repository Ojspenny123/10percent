"use client";

import Link from "next/link";
import { Pill } from "@/components/ui";
import { buttonClass } from "@/components/ui";
import { setGuideAction } from "@/lib/local/actions";
import { GUIDE_INTRO, guideSteps } from "@/lib/guide";
import type { GameState } from "@/engine/types";

export function GuideCard({ state }: { state: GameState }) {
  const steps = guideSteps(state);
  const left = steps.filter((step) => !step.done).length;
  if (state.guideHidden || left === 0) return null;
  const next = steps.find((step) => !step.done)!;
  return (
    <section aria-label="Getting started" className="rounded-[14px] border border-line border-l-4 border-l-brand bg-white p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="max-w-xl">
          <h2 className="text-base font-bold text-ink">Your first weeks <Pill tone="teal" className="ml-1">{steps.length - left} of {steps.length}</Pill></h2>
          <p className="mt-1 text-sm text-muted">{GUIDE_INTRO}</p>
        </div>
        <form action={setGuideAction}>
          <input type="hidden" name="hidden" value="1" />
          <button className={buttonClass("secondary")}>Skip the guide</button>
        </form>
      </div>
      <ol className="mt-3 space-y-1.5 text-sm">
        {steps.map((step) => (
          <li key={step.id} className="flex flex-wrap items-baseline gap-x-2">
            <span aria-hidden>{step.done ? "✓" : "○"}</span>
            <span className={step.done ? "text-muted line-through" : "font-semibold text-ink"}>{step.label}</span>
            {step.done ? <span className="sr-only">done</span> : <span className="text-muted">{step.why}</span>}
          </li>
        ))}
      </ol>
      <Link href={next.href} className={`${buttonClass()} mt-3`}>{next.label}</Link>
    </section>
  );
}
