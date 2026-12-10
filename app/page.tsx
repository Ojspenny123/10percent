import { createGameAction, loadSlotAction } from "@/lib/actions";
import { buttonClass, FlashBanner } from "@/components/ui";
import { CITIES } from "@/engine";
import { formatDate, money } from "@/lib/format";
import { listSlots } from "@/lib/game";
import { savedLabel } from "@/lib/save-diff";

export const dynamic = "force-dynamic";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  const params = await searchParams;
  const slots = await listSlots();
  const bySlot = new Map(slots.map((slot) => [slot.slot, slot]));
  const latest = [...slots].sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime())[0];
  const now = Date.now();
  return (
    <main className="mx-auto max-w-5xl px-4 py-12">
      <h1 className="border-b-[6px] border-ink pb-2 text-5xl font-black uppercase leading-none tracking-tighter sm:text-7xl">Ten Percent</h1>
      <p className="mt-2 text-xs font-black uppercase tracking-widest text-accent">The talent agency trade paper</p>
      <p className="mt-4 max-w-xl text-lg text-muted">
        Sign real actors. Book them into films and series that do not exist yet. Take ten percent, and try not to lose them.
      </p>
      {latest ? (
        <form action={loadSlotAction} className="mt-6 border-2 border-ink p-5">
          <input type="hidden" name="id" value={latest.id} />
          <p className="text-sm text-muted">Most recent save · slot {latest.slot}</p>
          <p className="font-black tracking-tight text-2xl">{latest.agencyName}</p>
          <p className="text-sm text-muted">
            {formatDate({ year: latest.year, week: latest.week })} · {money(latest.cash)} · {latest.roster} on the roster · {savedLabel(latest.savedAt, now)}
          </p>
          <button className={`${buttonClass()} mt-3`}>Continue</button>
        </form>
      ) : null}
      <FlashBanner error={params.error} notice={params.notice} />
      <div className="mt-10 grid gap-6 lg:grid-cols-[1.1fr_0.9fr]">
        <form action={createGameAction} className="border border-line bg-white p-6">
          <h2 className="font-black tracking-tight text-2xl">Open a shop</h2>
          <label className="mt-4 block text-sm">
            Agency name
            <input name="name" required minLength={2} defaultValue="Paper Lantern" className="mt-1 w-full border border-line bg-white px-3 py-2" />
          </label>
          <fieldset className="mt-4">
            <legend className="text-sm">Start era</legend>
            <div className="mt-2 grid gap-2 sm:grid-cols-3">
              {[
                ["1990s", "1995", "Working-age actors of the mid-90s."],
                ["2000s", "2005", "The mid-2000s roster."],
                ["today", "2026", "Whoever is working now."],
              ].map(([value, year, copy]) => (
                <label key={value} className="border border-line bg-white p-3 text-sm">
                  <input type="radio" name="era" value={value} defaultChecked={value === "today"} className="mr-2" />
                  <span className="font-medium">{year}</span>
                  <span className="mt-1 block text-muted">{copy}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <fieldset className="mt-4">
            <legend className="text-sm">Home city</legend>
            <div className="mt-2 max-h-72 space-y-2 overflow-y-auto pr-1">
              {CITIES.map((city) => (
                <label key={city.id} className="block border border-line bg-white p-3 text-sm">
                  <input type="radio" name="city" value={city.id} defaultChecked={city.id === "los-angeles"} className="mr-2" />
                  <span className="font-medium">{city.city}</span>
                  <span className="text-muted"> · {city.country} · Tentpole offers: {city.tentpole}</span>
                  <span className="mt-1 block text-muted">{city.pros} {city.cons}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <label className="mt-4 block text-sm">
            Save slot
            <select name="slot" className="mt-1 w-full border border-line bg-white px-3 py-2" defaultValue="1">
              {[1, 2, 3, 4, 5].map((slot) => (
                <option key={slot} value={slot}>
                  Slot {slot}
                  {bySlot.get(slot) ? ` · replaces ${bySlot.get(slot)!.agencyName}` : " · empty"}
                </option>
              ))}
            </select>
          </label>
          <button className={`${buttonClass()} mt-5`}>Start the agency</button>
          <p className="mt-3 text-xs text-muted">Opening cash is $400,000. The roster starts empty. Rivals already have clients.</p>
        </form>
        <div className="space-y-3">
          <h2 className="font-black tracking-tight text-2xl">Saves</h2>
          {[1, 2, 3, 4, 5].map((slot) => {
            const saved = bySlot.get(slot);
            return (
              <div key={slot} className="flex items-center justify-between gap-3 border border-line bg-white px-4 py-3">
                <div>
                  <p className="font-medium">{saved ? saved.agencyName : `Slot ${slot}`}</p>
                  <p className="text-sm text-muted">
                    {saved ? `${saved.era} · ${formatDate({ year: saved.year, week: saved.week })} · ${money(saved.cash)} · ${saved.roster} on the roster · ${savedLabel(saved.savedAt, now)}` : "Empty"}
                  </p>
                </div>
                {saved ? (
                  <form action={loadSlotAction}>
                    <input type="hidden" name="id" value={saved.id} />
                    <button className={buttonClass("secondary")}>Continue</button>
                  </form>
                ) : null}
              </div>
            );
          })}
        </div>
      </div>
    </main>
  );
}
