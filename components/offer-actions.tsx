import Link from "next/link";
import { buttonClass } from "@/components/ui";
import { acceptOfferAction, declineOfferAction } from "@/lib/local/actions";
import { money } from "@/lib/format";
import type { GameState } from "@/engine/types";

/** A client's unanswered offers, with the answer buttons beside them. */
export function PendingOffers({ state, personId, back }: { state: GameState; personId: number; back: string }) {
  const offers = state.offers.filter((offer) => offer.personId === personId && offer.status === "pending");
  if (offers.length === 0) return null;
  return (
    <ul className="mt-2 space-y-2">
      {offers.map((offer) => {
        const project = state.projects.find((row) => row.id === offer.projectId);
        return (
          <li key={offer.id} className="flex flex-wrap items-center justify-between gap-2 border border-dashed border-brand bg-white px-3 py-2 text-sm">
            <span>
              <span className="font-semibold">{project?.title ?? "A project"}</span>, {offer.role}, {money(offer.fee)}
            </span>
            <span className="flex items-center gap-2">
              <form action={acceptOfferAction}>
                <input type="hidden" name="offerId" value={offer.id} />
                <input type="hidden" name="back" value={back} />
                <button className={buttonClass()}>Accept</button>
              </form>
              <form action={declineOfferAction}>
                <input type="hidden" name="offerId" value={offer.id} />
                <input type="hidden" name="back" value={back} />
                <button className={buttonClass("secondary")}>Decline</button>
              </form>
              <Link href={`/offers?offer=${offer.id}`} className="text-sm underline">Negotiate</Link>
            </span>
          </li>
        );
      })}
    </ul>
  );
}
