import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader, SectionTitle } from "@/components/ui";
import { ChallengeLine } from "@/components/challenge-line";
import { ACHIEVEMENTS, formatDate, hallOfFame } from "@/engine";
import { money } from "@/lib/format";
import { readSlot } from "@/lib/game";

export const dynamic = "force-dynamic";

export default async function LegacyPage() {
  const active = await readSlot();
  if (!active) redirect("/");
  const { state } = active;
  const fame = hallOfFame(state);
  const unlocked = new Map((state.achievements ?? []).map((row) => [row.id, row.date]));
  const empty = (text: string) => <li className="py-2 text-muted">{text}</li>;
  return (
    <main>
      <PageHeader title="Hall of fame" lede="The records your agency has set." />
      <ChallengeLine state={state} />
      <div className="grid gap-8 md:grid-cols-2">
        <section>
          <SectionTitle>Biggest hits</SectionTitle>
          <ol className="divide-y divide-line text-sm">
            {fame.hits.length === 0 ? empty("No box office yet.") : null}
            {fame.hits.map((project) => (
              <li key={project.id} className="flex justify-between gap-3 py-2">
                <Link href={`/projects/${project.id}`} className="font-semibold hover:text-accent">{project.title}</Link>
                <span className="tabular-nums">{money(project.totalGross ?? 0)}</span>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <SectionTitle>Best reviewed</SectionTitle>
          <ol className="divide-y divide-line text-sm">
            {fame.reviewed.length === 0 ? empty("No reviews yet.") : null}
            {fame.reviewed.map((project) => (
              <li key={project.id} className="flex justify-between gap-3 py-2">
                <Link href={`/projects/${project.id}`} className="font-semibold hover:text-accent">{project.title}</Link>
                <span className="tabular-nums">{project.criticScore} from critics</span>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <SectionTitle>Biggest pay days</SectionTitle>
          <ol className="divide-y divide-line text-sm">
            {fame.deals.length === 0 ? empty("No deals signed yet.") : null}
            {fame.deals.map(({ project, member }) => (
              <li key={`${project.id}${member.personId}`} className="flex justify-between gap-3 py-2">
                <span><Link href={`/actors/${member.personId}`} className="font-semibold hover:text-accent">{member.name}</Link>, {project.title}</span>
                <span className="tabular-nums">{money(member.fee)}</span>
              </li>
            ))}
          </ol>
        </section>
        <section>
          <SectionTitle>Most decorated</SectionTitle>
          <ol className="divide-y divide-line text-sm">
            {fame.winners.length === 0 ? empty("No wins yet.") : null}
            {fame.winners.map((row) => (
              <li key={row.personId} className="flex justify-between gap-3 py-2">
                <Link href={`/actors/${row.personId}`} className="font-semibold hover:text-accent">{row.name}</Link>
                <span>{row.wins} {row.wins === 1 ? "win" : "wins"}</span>
              </li>
            ))}
          </ol>
        </section>
      </div>
      {fame.legends.length ? (
        <section className="mt-8">
          <SectionTitle>Retired legends</SectionTitle>
          <ul className="flex flex-wrap gap-x-5 gap-y-1 py-2 text-sm">
            {fame.legends.map((client) => <li key={client.personId}><Link href={`/actors/${client.personId}`} className="font-semibold hover:text-accent">{client.name}</Link></li>)}
          </ul>
        </section>
      ) : null}
      <section className="mt-8">
        <SectionTitle>Achievements, {unlocked.size} of {ACHIEVEMENTS.length}</SectionTitle>
        <ul className="mt-3 grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {ACHIEVEMENTS.map((achievement) => {
            const date = unlocked.get(achievement.id);
            return (
              <li key={achievement.id} className={`border-t-2 p-3 text-sm ${date ? "border-pop bg-wash" : "border-line text-muted"}`}>
                <strong className="block">{achievement.label}</strong>
                {achievement.how}
                <span className="block text-xs">{date ? `Unlocked ${formatDate(date)}` : "Not yet"}</span>
              </li>
            );
          })}
        </ul>
      </section>
    </main>
  );
}
