import Link from "next/link";
import { SectionTitle, buttonClass } from "@/components/ui";
import { BREAK_WEEKS, absWeek, directingShare, CAREER_GOALS, bondsFor, breakHold, breakStart, formatDate, onBreak } from "@/engine";
import { FocusSlider } from "@/components/focus-slider";
import { endBreakAction, goalAction, startBreakAction } from "@/lib/local/actions";
import type { Client, GameState, GoalKind } from "@/engine/types";

const WORDS = { friends: "Friends with", rivals: "Feuding with", couple: "Seeing" } as const;

/** The career plan you agreed, and who they have history with. */
export function PlanAndPeople({ state, card, mine }: { state: GameState; card: Client; mine: boolean }) {
  const bonds = bondsFor(state, card.personId);
  if (!mine && bonds.length === 0) return null;
  const goal = card.goal;
  const hold = breakHold(state, card.personId);
  const resting = onBreak(state, card.personId);
  const starts = mine && !resting ? breakStart(state, card.personId) : null;
  return (
    <div className="mb-6 grid gap-6 md:grid-cols-2">
      {mine && !card.retired ? (
        <section className="md:col-span-2">
          <SectionTitle>Acting or directing</SectionTitle>
          <p className="mt-2 text-sm text-muted">Slide towards directing and they get directing jobs and pitches, with fewer acting parts.</p>
          <FocusSlider personId={card.personId} share={directingShare(card)} canDirectWell={(card.directorAcclaim ?? card.directingAptitude ?? 0) >= 50} />
        </section>
      ) : null}
      {mine && !card.retired ? (
        <section className="md:col-span-2">
          <SectionTitle>Take a break</SectionTitle>
          {resting && hold ? (
            <>
              <p className="mt-2 text-sm">
                {absWeek(hold.start) <= absWeek(state.date) ? <><strong>On a break until {formatDate(hold.end)}.</strong> No new offers come in while it lasts.</> : <><strong>Break planned from {formatDate(hold.start)} to {formatDate(hold.end)}.</strong> It starts after their last booked job. No new offers come in from now.</>}
              </p>
              <form action={endBreakAction} className="mt-2">
                <input type="hidden" name="personId" value={card.personId} />
                <button className={buttonClass("secondary")}>End the break</button>
              </form>
            </>
          ) : (
            <>
              <p className="mt-2 text-sm text-muted">Time off starts after their last booked job{starts ? ` (${formatDate(starts)})` : ""}. No new offers, directing jobs or invites come in until it ends. You can end it early.</p>
              <form action={startBreakAction} className="mt-2 flex flex-wrap gap-2 text-sm">
                <input type="hidden" name="personId" value={card.personId} />
                <select name="weeks" aria-label="Length of the break" defaultValue="8" className="border border-line px-2 py-1">
                  {BREAK_WEEKS.map((weeks) => <option key={weeks} value={weeks}>{weeks === 52 ? "A year" : `${weeks} weeks`}</option>)}
                </select>
                <button className={buttonClass("secondary")}>Plan a break</button>
              </form>
            </>
          )}
        </section>
      ) : null}
      {mine ? (
        <section>
          <SectionTitle>Career plan</SectionTitle>
          {goal ? (
            <p className="mt-2 text-sm">
              <strong>{CAREER_GOALS[goal.kind].label}.</strong> {goal.done ? `Done on ${formatDate(goal.done)}.` : `${CAREER_GOALS[goal.kind].target} Agreed ${formatDate(goal.since)}.`}
            </p>
          ) : <p className="mt-2 text-sm text-muted">No plan yet. Agree one and delivering it wins real loyalty.</p>}
          <form action={goalAction} className="mt-2 flex flex-wrap gap-2 text-sm">
            <input type="hidden" name="personId" value={card.personId} />
            <select name="kind" aria-label="Career plan" defaultValue={goal?.kind ?? "prestige"} className="border border-line px-2 py-1">
              {(Object.keys(CAREER_GOALS) as GoalKind[]).map((kind) => <option key={kind} value={kind}>{CAREER_GOALS[kind].label}</option>)}
            </select>
            <button className={buttonClass("secondary")}>{goal ? "Change plan" : "Agree plan"}</button>
          </form>
        </section>
      ) : null}
      <section>
        <SectionTitle>Relationships</SectionTitle>
        {bonds.length === 0 ? <p className="mt-2 text-sm text-muted">Nothing yet. These form on set.</p> : null}
        <ul className="mt-2 text-sm">
          {bonds.map((bond) => (
            <li key={bond.otherId}>{WORDS[bond.kind]} <Link href={`/actors/${bond.otherId}`} className="font-semibold underline hover:text-accent">{bond.name}</Link></li>
          ))}
        </ul>
      </section>
    </div>
  );
}
