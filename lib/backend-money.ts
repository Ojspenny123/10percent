import { cmpDate } from "@/engine/schedule";
import type { BackendStyle, GameDate, GameState } from "@/engine/types";

/** One client's backend on one film, in agency money (your commission, not the actor's gross). */
export type BackendRow = {
  projectId: string;
  personId: number;
  title: string;
  name: string;
  points: number;
  style: BackendStyle;
  /** Set while the film is still to open. */
  opens: GameDate | null;
  paid: number;
  toCome: number;
  nextDue: GameDate | null;
};

export function backendBook(state: GameState): BackendRow[] {
  const rows: BackendRow[] = [];
  for (const project of state.projects) {
    if (project.kind !== "film" || project.historical) continue;
    for (const member of project.cast) {
      if (!member.isPlayerClient) continue;
      const mine = (state.payouts ?? []).filter((row) => row.projectId === project.id && row.personId === member.personId && row.kind !== "profit");
      const style = member.backendStyle ?? (member.backend > 0 ? "box_office" : "none");
      const live = !project.cancelled && !member.writtenOut && member.active;
      const opens = live && cmpDate(project.release, state.date) > 0 ? project.release : null;
      const hasPoints = style !== "none" && member.backend > 0;
      // Show anything with money on it, points still waiting for the opening, or points that came to nothing.
      if (!mine.length && !(hasPoints && live)) continue;
      const share = (list: typeof mine) => list.reduce((sum, row) => sum + Math.round((row.amount * row.commissionRate) / 100), 0);
      const waiting = mine.filter((row) => !row.paid).sort((a, b) => cmpDate(a.due, b.due));
      rows.push({
        projectId: project.id,
        personId: member.personId,
        title: project.title,
        name: member.name,
        points: member.backend,
        style,
        opens,
        paid: share(mine.filter((row) => row.paid)),
        toCome: share(waiting),
        nextDue: waiting[0]?.due ?? null,
      });
    }
  }
  // Money still moving first, then films yet to open, then finished ones.
  const rank = (row: BackendRow) => (row.toCome > 0 ? 0 : row.opens ? 1 : 2);
  return rows.sort((a, b) => rank(a) - rank(b) || b.toCome - a.toCome || b.paid - a.paid);
}
