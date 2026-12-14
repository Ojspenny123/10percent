import Link from "next/link";
import { buttonClass } from "@/components/ui";
import { absWeek, formatDate, pendingConflictMessage } from "@/engine";
import { acceptOfferAction, declineOfferAction } from "@/lib/local/actions";
import { backendLabel, money } from "@/lib/format";
import type { GameState, Offer, Project } from "@/engine/types";

function overlap(a: Project, b: Project): boolean {
  const end = (project: Project) => absWeek(project.shootStart) + Math.max(1, project.shootWeeks) - 1;
  return absWeek(a.prepStart) <= end(b) && absWeek(b.prepStart) <= end(a);
}

/** Every open offer for each client, side by side. */
export function CompareOffers({ state }: { state: GameState }) {
  const open = state.offers.filter((offer) => offer.status === "pending");
  const clients = state.clients.filter((client) => client.agency === "player" && open.some((offer) => offer.personId === client.personId));
  if (clients.length === 0) return <p className="text-sm text-muted">No open offers to compare.</p>;
  return (
    <div className="space-y-8">
      {clients.map((client) => {
        const offers = open.filter((offer) => offer.personId === client.personId);
        const rate = client.contract?.commission ?? 0;
        const projectOf = (offer: Offer) => state.projects.find((row) => row.id === offer.projectId)!;
        const clash = (offer: Offer) => {
          const project = projectOf(offer);
          const others = offers.filter((row) => row.id !== offer.id && overlap(project, projectOf(row))).map((row) => projectOf(row).title);
          return [pendingConflictMessage(state, client.personId, project, offer.blocks), others.length ? `Same dates as ${others.join(" and ")}` : null].filter(Boolean).join(" ") || "None";
        };
        const rows: [string, (offer: Offer) => string][] = [
          ["Role", (offer) => offer.role],
          ["Fee (guaranteed)", (offer) => money(offer.fee)],
          [`Your cut of fee (${rate}%, guaranteed)`, (offer) => money(Math.round((offer.fee * rate) / 100))],
          ["Backend (an estimate, depends on box office)", (offer) => backendLabel(offer.backendStyle, offer.backend)],
          ["Prep starts", (offer) => formatDate(projectOf(offer).prepStart)],
          ["Shoot", (offer) => `${formatDate(projectOf(offer).shootStart)}, ${projectOf(offer).shootWeeks} weeks`],
          ["Genre", (offer) => projectOf(offer).genres.join(", ")],
          ["Budget", (offer) => money(projectOf(offer).budget)],
          ["Prestige", (offer) => String(offer.prestige)],
          ["Risk (higher is riskier, a rating not a probability)", (offer) => String(offer.risk)],
          ["Clashes", clash],
          ["Answer by", (offer) => formatDate(offer.expires)],
        ];
        return (
          <section key={client.personId}>
            <h2 className="mb-2 text-xl font-black tracking-tight">{client.name}</h2>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b-2 border-brand align-bottom">
                    <th className="w-32 py-2" />
                    {offers.map((offer) => (
                      <th key={offer.id} className="min-w-40 px-2 py-2 font-black">
                        <Link href={`/offers?offer=${offer.id}`} className="hover:text-accent">{projectOf(offer).title}</Link>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map(([label, value]) => (
                    <tr key={label} className="border-b border-line align-top">
                      <th className="py-2 font-normal text-muted">{label}</th>
                      {offers.map((offer) => <td key={offer.id} className="px-2 py-2">{value(offer)}</td>)}
                    </tr>
                  ))}
                  <tr>
                    <th />
                    {offers.map((offer) => (
                      <td key={offer.id} className="px-2 py-2">
                        <span className="flex gap-2">
                          <form action={acceptOfferAction}>
                            <input type="hidden" name="offerId" value={offer.id} />
                            <button className={buttonClass()}>Accept</button>
                          </form>
                          <form action={declineOfferAction}>
                            <input type="hidden" name="offerId" value={offer.id} />
                            <input type="hidden" name="back" value="/offers?view=compare" />
                            <button className={buttonClass("secondary")}>Decline</button>
                          </form>
                        </span>
                      </td>
                    ))}
                  </tr>
                </tbody>
              </table>
            </div>
          </section>
        );
      })}
    </div>
  );
}
