import Link from "next/link";
import { advanceAction, dismissDecisionAction } from "@/lib/local/actions";
import { formatDate, money } from "@/lib/format";
import type { GameState } from "@/engine/types";
import { expiringSoon, openDecisions } from "@/engine";
import { Breadcrumbs, RailLinks, SectionTabs, TabBar } from "@/components/nav";
import { PressScreen, type PressKind } from "@/components/press";
import { SaveStatus } from "@/components/save-status";
import { BackupReminder } from "@/components/backup-reminder";

const HEADLINES: Record<Extract<PressKind, "week" | "month" | "event">, string> = {
  week: "Next week's edition",
  month: "A month goes to press",
  event: "Chasing the next big story",
};

function Advance({ mode, label, className, version, disabled }: { mode: "week" | "month" | "event"; label: string; className: string; version: number; disabled: boolean }) {
  return (
    <form action={advanceAction} className={mode === "week" ? "w-full" : undefined}>
      <input type="hidden" name="version" value={version} />
      <input type="hidden" name="mode" value={mode} />
      <button className={className} disabled={disabled}>
        {label}
      </button>
      <PressScreen kind={mode} headline={HEADLINES[mode]} quick />
    </form>
  );
}

const nextButton = "flex h-[50px] w-full items-center justify-center gap-2 rounded-[10px] bg-brand text-base font-bold text-white hover:bg-brand-dark disabled:cursor-not-allowed disabled:bg-muted";
const skipButton = "flex h-[38px] w-full items-center justify-center rounded-[10px] border-[1.5px] border-brand bg-white text-[13px] font-semibold text-brand hover:bg-wash disabled:cursor-not-allowed disabled:border-line disabled:text-muted";

export function Shell({ state, version, slotId, children }: { state: GameState; version: number; slotId: string; children: React.ReactNode }) {
  const decisions = openDecisions(state);
  const first = decisions[0];
  const expiring = expiringSoon(state);
  const blocked = Boolean(state.gameOver) || decisions.length > 0;
  const repMax = 30;
  const repPct = Math.min(100, Math.round((state.agency.reputation / repMax) * 100));
  return (
    <div className="min-h-screen bg-[#f4faf9] md:flex">
      <aside className="hidden w-[232px] flex-none flex-col gap-5 border-r border-line bg-white px-3.5 pb-4 pt-5 md:sticky md:top-0 md:flex md:h-screen">
        <Link href="/dashboard" className="px-1.5">
          <span className="block text-[25px] font-black uppercase leading-[0.92] tracking-tighter text-brand">
            Ten<br />Percent
          </span>
          <span className="mt-2.5 block h-1 w-11 rounded-sm bg-pop" />
        </Link>
        <RailLinks decisions={decisions.length} nextHref={first?.href ?? "/dashboard"} />
        <div className="mt-auto flex flex-col gap-3">
          <div className="flex flex-col gap-2.5 rounded-xl bg-wash p-3.5">
            <div className="flex items-baseline justify-between text-[15px] font-bold tabular-nums">
              <span>{formatDate(state.date)}</span>
              <span title="Agency cash. Commission lands when a client starts shooting. Rent and salaries leave every four weeks.">{money(state.agency.cash)}</span>
            </div>
            <div className="flex flex-col gap-1.5">
              <div className="flex justify-between text-[12.5px] font-medium text-muted">
                <span className="truncate pr-2">{state.agency.name}, {state.agency.tier}</span>
                <span className="flex-none">Rep {state.agency.reputation}</span>
              </div>
              <div className="h-1.5 rounded-full bg-[#c4e2dd]"><div className="h-1.5 rounded-full bg-brand" style={{ width: `${repPct}%` }} /></div>
            </div>
          </div>
          {expiring.length > 0 ? <p className="text-[12.5px] leading-snug text-muted" aria-label="Closing soon">Closing soon: {expiring.join("; ")}.</p> : null}
          <Advance mode="week" label="Next week →" className={nextButton} version={version} disabled={blocked} />
          <div className="grid grid-cols-2 gap-2">
            <Advance mode="month" label="Skip a month" className={skipButton} version={version} disabled={blocked} />
            <Advance mode="event" label="To next event" className={skipButton} version={version} disabled={blocked} />
          </div>
          <SaveStatus lastSaved={formatDate(state.lastAutosave ?? state.date)} up />
        </div>
      </aside>

      <div className="min-w-0 flex-1 pb-[88px] md:pb-10">
        <header className="flex items-center justify-between gap-3 border-b border-line bg-white px-4 py-3 md:hidden">
          <Link href="/dashboard" className="text-xl font-black uppercase leading-none tracking-tighter text-brand">Ten Percent</Link>
          <span className="rounded-full bg-wash px-3 py-1.5 text-[13.5px] font-bold tabular-nums">{formatDate(state.date)} · {money(state.agency.cash)}</span>
        </header>
        <div className="border-b border-line bg-white px-4 pt-3 md:px-8 md:pt-4">
          <Breadcrumbs />
          <SectionTabs />
        </div>
        <div className="mx-auto max-w-[1100px] px-4 py-5 md:px-8">
          <BackupReminder slotId={slotId} />
          {first ? (
            <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-1 rounded-xl border border-pop bg-alert px-4 py-2.5 text-sm">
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
      </div>

      <div className="fixed bottom-[78px] right-4 z-20 w-auto md:hidden">
        <Advance mode="week" label="Next week →" className="flex h-12 items-center rounded-full bg-brand px-5 text-[15px] font-bold text-white shadow-lg disabled:bg-muted" version={version} disabled={blocked} />
      </div>
      <TabBar decisions={decisions.length} />
    </div>
  );
}
