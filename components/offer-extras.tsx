import { buttonClass } from "@/components/ui";
import { historyOn, packageDirectors, packageOdds } from "@/engine";
import { packageAction } from "@/lib/local/actions";
import { money } from "@/lib/format";
import type { GameState, Offer, Project } from "@/engine/types";

const WORDS = { friends: "is friends with", rivals: "does not get on with", couple: "is seeing" } as const;

export function CastHistory({ state, personId, project }: { state: GameState; personId: number; project: Project }) {
  const history = historyOn(state, personId, project);
  if (history.length === 0) return null;
  const name = state.clients.find((client) => client.personId === personId)?.name ?? "Your client";
  return (
    <ul className="mt-3 bg-wash px-3 py-2 text-sm">
      {history.map((bond) => <li key={bond.otherId}>{name} {WORDS[bond.kind]} {bond.name}, who is in the cast.</li>)}
    </ul>
  );
}

export function PackageDeal({ state, offer }: { state: GameState; offer: Offer }) {
  const project = state.projects.find((row) => row.id === offer.projectId);
  if (project?.packaged) {
    return <p className="mt-3 rounded-[10px] border border-brand px-3 py-2 text-sm">Package deal: {project.directorName} directs. Packaging fee {money(project.packaged.fee)}{project.packaged.paid ? ", paid" : " when you sign"}.</p>;
  }
  const directors = packageDirectors(state, offer);
  if (directors.length === 0) return null;
  return (
    <form action={packageAction} className="mt-3 flex flex-wrap items-center gap-2 border-2 border-dashed border-brand px-3 py-2 text-sm">
      <input type="hidden" name="offerId" value={offer.id} />
      <span className="font-semibold">Package your director too</span>
      <select name="directorId" aria-label="Director to package" className="border border-line px-2 py-1">
        {directors.map((director) => <option key={director.personId} value={director.personId}>{director.name}, {packageOdds(state, director)}% chance</option>)}
      </select>
      <button className={buttonClass("secondary")}>Propose it</button>
      <span className="w-full text-xs text-muted">If the studio agrees: 8% more for your actor and a 3% packaging fee. One try per film.</span>
    </form>
  );
}
