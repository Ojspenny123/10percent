"use client";

import Link from "next/link";
import { redirect } from "next/navigation";
import { AwardsReveal } from "@/components/awards-reveal";
import { PageHeader, buttonClass } from "@/components/ui";
import { closeNightAction } from "@/lib/local/actions";
import { ceremonyScript } from "@/lib/ceremony";
import { useQuery, useActive } from "@/lib/local/provider";

export default function AwardsNightPage() {
  const query = useQuery() as { c?: string; y?: string };
  const active = useActive();
  if (!active) redirect("/");
  const { state } = active;
  const records = state.awards.filter((award) => award.ceremonyId === query.c && award.year === Number(query.y)).reverse();
  if (records.length === 0) redirect("/awards");
  const tonight = state.nights?.some((night) => night.ceremonyId === query.c && night.year === Number(query.y));
  return (
    <main className="max-w-2xl">
      <PageHeader title={`${records[0]!.ceremony} ${records[0]!.year}`} lede="The night, one envelope at a time." />
      <AwardsReveal
        key={`${query.c}${query.y}`}
        ceremony={ceremonyScript(state, records)}
        leave={tonight ? (
          <form action={closeNightAction}>
            <input type="hidden" name="ceremonyId" value={query.c} />
            <input type="hidden" name="year" value={query.y} />
            <button className={buttonClass()}>Call it a night</button>
          </form>
        ) : <Link href="/awards" className={buttonClass()}>All awards</Link>}
      />
    </main>
  );
}
