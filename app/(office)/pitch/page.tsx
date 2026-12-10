import { redirect } from "next/navigation";
import { Empty, FlashBanner, PageHeader, buttonClass } from "@/components/ui";
import { formatDate, pitchOdds, pitchedRecently, tierLabel } from "@/engine";
import { pitchAction } from "@/lib/actions";
import { readSlot } from "@/lib/game";

export const dynamic = "force-dynamic";

export default async function PitchPage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const query = await searchParams;
  const active = await readSlot();
  if (!active) redirect("/");
  const { state } = active;
  const calls = state.castingCalls ?? [];
  const clients = state.clients.filter((client) => client.agency === "player" && client.contract);
  return (
    <main>
      <PageHeader title="Pitch for roles" lede="Studios are casting these. Put a client forward and you may get an offer. Each client can be pitched once every four weeks." />
      <FlashBanner notice={query.notice} error={query.error} />
      {clients.length === 0 ? <Empty title="Nobody to pitch" body="Sign a client first." href="/talent" action="Go scouting" /> : null}
      {calls.length === 0 ? <p className="text-sm text-muted">No casting calls yet. Run a week.</p> : null}
      <ul className="grid gap-4 lg:grid-cols-2">
        {calls.map((call) => {
          const ready = clients.filter((client) => !pitchedRecently(state, client.personId)).sort((a, b) => pitchOdds(state, b, call) - pitchOdds(state, a, call));
          return (
            <li key={call.id} className="border-t-2 border-brand bg-white p-4">
              <h2 className="text-xl font-black tracking-tight">{call.genre} film needs a {call.role.toLowerCase()}</h2>
              <p className="text-sm text-muted">{tierLabel(call.tier)} budget. Closes {formatDate(call.closes)}.</p>
              {ready.length ? (
                <form action={pitchAction} className="mt-3 flex flex-wrap items-center gap-2 text-sm">
                  <input type="hidden" name="callId" value={call.id} />
                  <select name="personId" aria-label="Client to pitch" className="min-w-0 border border-line px-2 py-1">
                    {ready.map((client) => <option key={client.personId} value={client.personId}>{client.name}, {pitchOdds(state, client, call)}% chance</option>)}
                  </select>
                  <button className={buttonClass()}>Pitch them</button>
                </form>
              ) : clients.length ? <p className="mt-3 text-sm text-muted">Everyone has been pitched recently.</p> : null}
            </li>
          );
        })}
      </ul>
    </main>
  );
}
