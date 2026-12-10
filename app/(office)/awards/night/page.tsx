import Link from "next/link";
import { redirect } from "next/navigation";
import { AwardsReveal } from "@/components/awards-reveal";
import { PageHeader } from "@/components/ui";
import { readSlot } from "@/lib/game";

export const dynamic = "force-dynamic";

export default async function AwardsNightPage({ searchParams }: { searchParams: Promise<{ c?: string; y?: string }> }) {
  const query = await searchParams;
  const active = await readSlot();
  if (!active) redirect("/");
  const { state } = active;
  const records = state.awards.filter((award) => award.ceremonyId === query.c && award.year === Number(query.y)).reverse();
  if (records.length === 0) redirect("/awards");
  const yours = new Set(state.clients.filter((client) => client.agency === "player").map((client) => client.personId));
  return (
    <main className="max-w-2xl">
      <PageHeader title={`${records[0]!.ceremony} ${records[0]!.year}`} lede="The night, one envelope at a time." />
      <AwardsReveal
        key={`${query.c}${query.y}`}
        envelopes={records.map((record) => ({
          id: record.id,
          category: record.category,
          winnerIndex: record.winnerIndex,
          nominees: record.nominees.map((nominee, index) => ({ key: `${index}`, name: nominee.name, title: nominee.title, yours: nominee.personId != null && yours.has(nominee.personId) })),
        }))}
      />
      <p className="mt-4 text-sm"><Link href="/awards" className="underline">Back to awards</Link></p>
    </main>
  );
}
