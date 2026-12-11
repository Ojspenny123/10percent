"use client";

import { useFormStatus } from "react-dom";

export type PressKind = "open" | "start" | "load" | "week" | "month" | "event";

/** What each wait is actually doing, in the order it happens. */
const LINES: Record<PressKind, string[]> = {
  open: ["Unlocking the front door", "Pulling your files"],
  start: ["Calling in the actors", "Seating the rival agencies", "Drawing up the studio slate", "Printing your first edition"],
  load: ["Finding your files", "Catching up on the diary"],
  week: ["Reading the call sheets", "Counting the box office", "Setting next week's front page"],
  month: ["Running four weeks of business", "Counting the box office", "Stopping early if something needs you"],
  event: ["Running the weeks forward", "Stopping at the next thing that needs you"],
};

/** Widths of the dummy type, so the columns look like set text and not a progress bar. */
const COLUMNS = [
  [100, 92, 97, 85, 100, 60],
  [95, 100, 88, 96, 72, 100],
  [100, 83, 100, 91, 97, 45],
];

/**
 * A front page being typeset: the wait screen.
 *
 * The status lines are timed in CSS on purpose. A React state change in here while a form
 * action is running ends that form's "pending" status, and the screen vanishes mid-wait.
 */
export function Edition({ kind, headline, quick = false }: { kind: PressKind; headline: string; quick?: boolean }) {
  const lines = LINES[kind];
  return (
    // Short waits stay invisible: "quick" screens only appear after a quarter of a second.
    <div className={`press fixed inset-0 z-50 overflow-y-auto bg-white text-left text-ink ${quick ? "press-late" : ""}`} aria-busy="true">
      <div className="mx-auto flex min-h-full max-w-3xl flex-col justify-center px-5 py-10">
        <p className="border-b-[6px] border-pop bg-brand px-4 pb-3 pt-4 text-2xl font-black uppercase leading-none tracking-tighter text-white">Ten Percent</p>
        <p className="mt-6 text-balance text-4xl font-black leading-[0.95] tracking-tighter text-brand sm:text-6xl">{headline}</p>
        <div className="mt-6 grid grid-cols-2 gap-5 border-t border-brand pt-4 sm:grid-cols-3" aria-hidden="true">
          {COLUMNS.map((column, i) => (
            <div key={i} className={`space-y-2 ${i === 2 ? "hidden sm:block" : ""}`}>
              {column.map((width, j) => (
                <span key={j} className="press-type block h-2 bg-line" style={{ width: `${width}%`, animationDelay: `${(i * 6 + j) * 90}ms` }} />
              ))}
            </div>
          ))}
        </div>
        <div className="mt-8 h-1 overflow-hidden bg-wash" aria-hidden="true">
          <span className="press-bar block h-full w-1/3 bg-pop" />
        </div>
        <p className="sr-only" role="status">{headline}. Working.</p>
        {/* Each line lands on top of the last one and the final line stays. */}
        <p className="mt-3 grid text-base font-semibold" aria-hidden="true">
          {lines.map((line, i) => (
            <span key={line} className="press-line bg-white [grid-area:1/1]" style={{ animationDelay: `${i * 1600}ms` }}>{line}</span>
          ))}
        </p>
        <p className="press-line mt-1 text-sm text-muted" style={{ animationDelay: "9s" }}>Still working. A database that has been asleep can take a few seconds to wake.</p>
        <GiveUp />
      </div>
    </div>
  );
}

/**
 * Appears if a wait runs far too long. A plain link and CSS, so it still works when the page's
 * scripts never arrived.
 */
export function GiveUp() {
  return (
    <p className="press-line mt-4 text-sm" style={{ animationDelay: "20s" }}>
      Taking too long? <a href="" className="font-semibold text-accent underline">Reload the page</a>. Your last saved week is kept.
    </p>
  );
}

/**
 * Put inside a form: covers the page while that form's action runs.
 * `{name}` and `{city}` in the headline are filled from what was posted.
 */
export function PressScreen({ kind, headline, cities, quick }: { kind: PressKind; headline: string; cities?: Record<string, string>; quick?: boolean }) {
  const { pending, data } = useFormStatus();
  if (!pending) return null;
  const name = String(data?.get("name") ?? "").trim() || "Your agency";
  const city = cities?.[String(data?.get("city") ?? "")] ?? "town";
  return <Edition kind={kind} quick={quick} headline={headline.replace("{name}", name).replace("{city}", city)} />;
}
