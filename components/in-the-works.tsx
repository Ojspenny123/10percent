import Link from "next/link";
import { absWeek, formatDate, phaseAt } from "@/engine";
import type { GameState } from "@/engine/types";

/** Your agency's projects that are still on their way, with the stage each has reached. */
export function InTheWorks({ state }: { state: GameState }) {
  const projects = state.projects
    .filter((project) => project.playerInvolved && !project.cancelled && !project.ended)
    .sort((a, b) => absWeek(a.prepStart) - absWeek(b.prepStart));
  if (projects.length === 0) return null;
  return (
    <section className="mt-8">
      <h2 className="mb-3 text-2xl font-black tracking-tight">In the works</h2>
      <ul className="divide-y divide-line border-y border-line text-sm">
        {projects.map((project) => {
          const phase = phaseAt(project, state.date);
          return (
            <li key={project.id} className="flex flex-wrap items-center justify-between gap-2 py-3">
              <Link href={`/projects/${project.id}`} className="font-semibold hover:text-accent">{project.title}</Link>
              <span className="text-muted">{project.genres[0]}, shoots {formatDate(project.shootStart)}</span>
              <span className="bg-wash px-2.5 py-1 text-xs font-medium" title={phase.detail}>{phase.label}</span>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
