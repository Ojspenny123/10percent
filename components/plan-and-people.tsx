import Link from "next/link";
import { SectionTitle, buttonClass } from "@/components/ui";
import { CAREER_GOALS, bondsFor, formatDate } from "@/engine";
import { goalAction } from "@/lib/local/actions";
import type { Client, GameState, GoalKind } from "@/engine/types";

const WORDS = { friends: "Friends with", rivals: "Feuding with", couple: "Seeing" } as const;

/** The career plan you agreed, and who they have history with. */
export function PlanAndPeople({ state, card, mine }: { state: GameState; card: Client; mine: boolean }) {
  const bonds = bondsFor(state, card.personId);
  if (!mine && bonds.length === 0) return null;
  const goal = card.goal;
  return (
    <div className="mb-6 grid gap-6 md:grid-cols-2">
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
