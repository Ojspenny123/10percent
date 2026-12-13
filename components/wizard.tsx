"use client";

import { useEffect, useState, type ReactNode } from "react";
import { buttonClass } from "@/components/ui";

export type WizardStep = { id: string; label: string; done: boolean; node: ReactNode; /** What stops Next, if anything. */ block?: string };

/**
 * A step-by-step window. It keeps its own place, so a form inside a step can save and the
 * window stays where it was. `keepMounted` holds every step in the page so one form can span several.
 */
export function Wizard({ title, steps, storeKey, start, keepMounted = false, finish, onClose, notice, error }: { notice?: string; error?: string; title: string; steps: WizardStep[]; storeKey: string; start?: string; keepMounted?: boolean; finish?: ReactNode; onClose?: () => void }) {
  const first = Math.max(0, steps.findIndex((step) => step.id === start));
  const [index, setIndex] = useState(first);
  useEffect(() => {
    try {
      const saved = sessionStorage.getItem(`wizard:${storeKey}`);
      const found = steps.findIndex((step) => step.id === saved);
      if (found >= 0) setIndex(found);
    } catch {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [storeKey]);
  useEffect(() => {
    try { sessionStorage.setItem(`wizard:${storeKey}`, steps[index]?.id ?? ""); } catch {}
  }, [index, steps, storeKey]);
  const step = steps[Math.min(index, steps.length - 1)]!;
  const last = index >= steps.length - 1;
  return (
    <div className="fixed inset-0 z-50 flex items-stretch justify-center bg-ink/60 p-0 sm:items-center sm:p-6" role="dialog" aria-modal="true" aria-label={title}>
      <div className="flex max-h-full w-full max-w-4xl flex-col bg-white shadow-xl">
        <header className="border-b-4 border-pop px-4 py-3">
          <div className="flex items-start justify-between gap-3">
            <h2 className="text-xl font-black tracking-tight">{title}</h2>
            <button type="button" className="text-sm font-semibold text-accent hover:underline" onClick={() => onClose?.()}>Close for now</button>
          </div>
          <ol className="mt-2 flex flex-wrap gap-1 text-xs sm:text-sm" aria-label="Steps">
            {steps.map((row, position) => (
              <li key={row.id}>
                <button type="button" onClick={() => setIndex(position)} aria-current={position === index ? "step" : undefined} className={`border-2 px-2 py-1 ${position === index ? "border-brand bg-brand text-white" : row.done ? "border-brand bg-wash font-semibold" : "border-line text-muted"}`}>
                  {position + 1}. {row.label}{row.done && position !== index ? " ✓" : ""}
                </button>
              </li>
            ))}
          </ol>
        </header>
        {error ? <p role="alert" className="bg-alert px-4 py-2 text-sm font-semibold">{error}</p> : notice ? <p className="bg-wash px-4 py-2 text-sm">{notice}</p> : null}
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {keepMounted ? steps.map((row) => <div key={row.id} hidden={row.id !== step.id}>{row.node}</div>) : step.node}
        </div>
        <footer className="flex flex-wrap items-center justify-between gap-2 border-t border-line px-4 py-3 text-sm">
          <button type="button" className={buttonClass("secondary")} disabled={index === 0} onClick={() => setIndex(index - 1)}>Back</button>
          <span className="text-muted">{step.block ?? (step.done ? "Done. Move on when you are ready." : "")}</span>
          {last ? (finish ?? null) : <button type="button" className={buttonClass()} disabled={Boolean(step.block)} onClick={() => setIndex(index + 1)}>Next: {steps[index + 1]!.label}</button>}
        </footer>
      </div>
    </div>
  );
}
