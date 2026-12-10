import Link from "next/link";
import { Suspense } from "react";
import { advanceAction, dismissDecisionAction } from "@/lib/actions";
import { formatDate, money } from "@/lib/format";
import type { GameState } from "@/engine/types";
import { openDecisions } from "@/engine";
import { buttonClass } from "@/components/ui";
import { Nav } from "@/components/nav";
import { PressScreen, type PressKind } from "@/components/press";
import { SaveStatus } from "@/components/save-status";

/**
 * Runs on every form submit: stamps the save version (so two tabs cannot
 * overwrite each other) and locks the buttons against double clicks.
 */
const submitScript = (version: number) =>
  `document.addEventListener("submit",function(event){var form=event.target;if(!form||!form.querySelector)return;var live=window.__TEN_VERSION;var input=form.querySelector("[name=version]");if(!input){input=document.createElement("input");input.type="hidden";input.name="version";form.appendChild(input);}if(live)input.value=String(live);else if(!input.value)input.value=${JSON.stringify(String(version))};window.setTimeout(function(){var buttons=form.querySelectorAll("button");for(var i=0;i<buttons.length;i++){var button=buttons[i];if(button.disabled)continue;button.disabled=true;button.setAttribute("aria-busy","true");if(!button.dataset.label)button.dataset.label=button.textContent;button.textContent="Working…";}},0);},true);`;

const HEADLINES: Record<Extract<PressKind, "week" | "month" | "event">, string> = {
  week: "Next week's edition",
  month: "A month goes to press",
  event: "Chasing the next big story",
};

function Advance({ mode, label, className, version, disabled }: { mode: "week" | "month" | "event"; label: string; className: string; version: number; disabled: boolean }) {
  return (
    <form action={advanceAction}>
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="mode" value={mode} />
      <button className={className} disabled={disabled}>
        {label}
      </button>
      <PressScreen kind={mode} headline={HEADLINES[mode]} quick />
    </form>
  );
}

export function Shell({ state, version, children }: { state: GameState; version: number; children: React.ReactNode }) {
  const decisions = openDecisions(state);
  const first = decisions[0];
  const blocked = Boolean(state.gameOver) || decisions.length > 0;
  const small = "text-sm font-semibold underline underline-offset-4 disabled:cursor-not-allowed disabled:text-muted disabled:no-underline";
  return (
    <div className="mx-auto min-h-screen max-w-6xl px-4 pb-24 sm:px-8 md:pb-10">
      <script dangerouslySetInnerHTML={{ __html: submitScript(version) }} />
      <header className="-mx-4 flex flex-wrap items-end justify-between gap-x-6 gap-y-2 border-b-[6px] border-pop bg-brand px-4 pb-3 pt-5 text-white sm:-mx-5 sm:px-5">
        <Link href="/dashboard" className="text-4xl font-black uppercase leading-none tracking-tighter sm:text-5xl">
          Ten Percent
        </Link>
        <div className="text-sm sm:text-right">
          <p className="font-semibold">
            {formatDate(state.date)} ·{" "}
            <span title="Agency cash. Commission lands when a client starts shooting. Rent and salaries leave every four weeks.">Cash {money(state.agency.cash)}</span>
          </p>
          <p className="text-white/85">
            {state.agency.name} · {state.agency.tier} · reputation {state.agency.reputation}
          </p>
        </div>
      </header>
      <Nav decisions={decisions.length} nextHref={first?.href ?? "/dashboard"} />
      <div className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div className="flex flex-wrap items-center gap-4">
          <Advance mode="week" label="Next week →" className={buttonClass()} version={version} disabled={blocked} />
          <Advance mode="month" label="Skip a month" className={small} version={version} disabled={blocked} />
          <Advance mode="event" label="Skip to next event" className={small} version={version} disabled={blocked} />
        </div>
        <Suspense fallback={<p className="text-xs text-muted">Last saved: {formatDate(state.lastAutosave ?? state.date)}</p>}>
          <SaveStatus lastSaved={formatDate(state.lastAutosave ?? state.date)} version={version} />
        </Suspense>
      </div>
      {first ? (
        <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-l-4 border-accent bg-alert px-4 py-2 text-sm">
          <p>
            <span className="font-semibold">
              {decisions.length} {decisions.length === 1 ? "decision" : "decisions"} before the week can end.
            </span>{" "}
            <Link href={first.href} className="underline underline-offset-4">
              {first.title}
            </Link>
          </p>
          <form action={dismissDecisionAction}>
            <input type="hidden" name="id" value={first.id} />
            <input type="hidden" name="back" value={first.href.split("#")[0] || "/dashboard"} />
            <button className="text-xs text-muted underline underline-offset-4">Skip this one</button>
          </form>
        </div>
      ) : null}
      {children}
    </div>
  );
}
