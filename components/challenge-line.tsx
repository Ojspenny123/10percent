import { CHALLENGES, RESCUE_WEEKS, addWeeks, formatDate } from "@/engine";
import type { GameState } from "@/engine/types";

export function ChallengeLine({ state }: { state: GameState }) {
  const challenge = state.challenge;
  if (!challenge) return null;
  const { label, goal } = CHALLENGES[challenge.id];
  const status = challenge.done
    ? `Complete on ${formatDate(challenge.done)}.`
    : challenge.failed
      ? "Missed."
      : challenge.id === "rescue" ? `Deadline ${formatDate(addWeeks(challenge.started, RESCUE_WEEKS))}.` : "";
  return <p className="mb-4 border-l-4 border-pop bg-alert px-3 py-2 text-sm"><strong>{label}.</strong> {goal} {status}</p>;
}
