import Link from "next/link";
import { buttonClass } from "@/components/ui";
import { levelOf } from "@/engine/award-shows";
import type { GameState } from "@/engine/types";
import { closeNightAction } from "@/lib/local/actions";

/** Ceremonies waiting to be watched or skipped. Neither is required to move on. */
export function AwardNights({ state }: { state: GameState }) {
  if (!state.nights?.length) return null;
  return (
    <div className="mb-6 space-y-3">
      {state.nights.map((night) => (
        <section key={`${night.ceremonyId}${night.year}`} className="flex flex-wrap items-center justify-between gap-3 border-t-[6px] border-pop bg-brand px-5 py-4 text-white">
          <div>
            <h2 className={`font-black tracking-tight !text-white ${levelOf(night.ceremonyId) === "top" ? "text-3xl" : "text-xl"}`}>It is {night.name} night</h2>
            <p className="text-sm text-white/80">{night.yours ? "You have people in the running." : "Nobody of yours is up, but the town is watching."}</p>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <Link href={`/awards/night?c=${night.ceremonyId}&y=${night.year}`} className="bg-white px-5 py-3 text-sm font-black text-brand-dark">Watch the ceremony</Link>
            <form action={closeNightAction}>
              <input type="hidden" name="ceremonyId" value={night.ceremonyId} />
              <input type="hidden" name="year" value={night.year} />
              <button className={`${buttonClass("secondary")}`}>Skip, just tell me the results</button>
            </form>
          </div>
        </section>
      ))}
    </div>
  );
}
