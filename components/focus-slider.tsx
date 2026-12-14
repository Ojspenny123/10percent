"use client";

import { useState } from "react";
import { buttonClass } from "@/components/ui";
import { setFocusAction } from "@/lib/local/actions";

/** Acting on the left, directing on the right. */
export function FocusSlider({ personId, share, canDirectWell }: { personId: number; share: number; canDirectWell: boolean }) {
  const [value, setValue] = useState(share);
  const note = value === 0
    ? "Only acting parts come in."
    : value === 100
      ? "Only directing jobs come in. Acting parts become rare."
      : `${100 - value}% acting, ${value}% directing. Acting parts get ${value >= 50 ? "scarcer" : "a little scarcer"}, and directing jobs and pitches start to arrive.`;
  return (
    <form action={setFocusAction} className="mt-2 text-sm">
      <input type="hidden" name="personId" value={personId} />
      <div className="flex items-center gap-3">
        <span className="w-14 text-right text-muted">Acting</span>
        <input type="range" name="focus" min={0} max={100} step={5} value={value} onChange={(event) => setValue(Number(event.target.value))} aria-label="Acting to directing" className="w-full max-w-xs accent-teal-700" />
        <span className="w-14 text-muted">Directing</span>
      </div>
      <p className="mt-1 text-muted">{note}{value >= 25 && !canDirectWell ? " They have little directing experience, so expect small films." : ""}</p>
      <button className={`${buttonClass("secondary")} mt-2`} disabled={value === share}>Set focus</button>
    </form>
  );
}
