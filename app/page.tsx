import { createGameAction, loadSlotAction } from "@/lib/actions";
import { RestoreForm } from "@/components/restore-form";
import { PressScreen } from "@/components/press";
import { BackupList } from "@/components/backup-list";
import { buttonClass, FlashBanner } from "@/components/ui";
import { CHALLENGES, CITIES } from "@/engine";
import { formatDate, money } from "@/lib/format";
import { listBackups, listSummaries } from "@/lib/game";
import { savedLabel } from "@/lib/save-diff";

export const dynamic = "force-dynamic";

const ERAS = [
  ["1990s", "1995", "Working actors of the mid-90s"],
  ["2000s", "2005", "The mid-2000s roster"],
  ["today", "2026", "Whoever is working now"],
] as const;

const CHOICE = "group block cursor-pointer border border-line p-3 text-sm has-[:checked]:border-pop has-[:checked]:bg-wash has-[:checked]:ring-1 has-[:checked]:ring-pop has-[:focus-visible]:outline-3 has-[:focus-visible]:outline-accent";

export default async function HomePage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  const params = await searchParams;
  const slots = await listSummaries();
  const backups = await listBackups();
  const bySlot = new Map(slots.map((slot) => [slot.slot, slot]));
  const recent = [...slots].sort((a, b) => new Date(b.savedAt).getTime() - new Date(a.savedAt).getTime());
  const [latest, ...others] = recent;
  const free = [1, 2, 3, 4, 5].find((slot) => !bySlot.has(slot)) ?? 1;
  const cityNames = Object.fromEntries(CITIES.map((city) => [city.id, city.city]));
  const now = Date.now();
  const summary = (slot: (typeof slots)[number]) =>
    `${formatDate({ year: slot.year, week: slot.week })}, ${money(slot.cash)} in the bank, ${slot.roster} ${slot.roster === 1 ? "client" : "clients"}. ${savedLabel(slot.savedAt, now)}.`;

  return (
    <main className="mx-auto max-w-5xl px-4 pb-12 pt-8">
      <h1 className="border-b-[6px] border-pop bg-brand px-5 pb-3 pt-5 text-5xl font-black uppercase leading-none tracking-tighter text-white sm:text-7xl">Ten Percent</h1>
      <FlashBanner error={params.error} notice={params.notice} />
      {process.env.TENPERCENT_TEMP_DB ? (
        <FlashBanner warn="Your saves are in the automatic starter database. Unless it has been claimed, it is deleted a day after it is made. Set DATABASE_URL in Netlify to keep them." />
      ) : null}

      {latest ? (
        <section className="flex flex-wrap items-end justify-between gap-4 border-b border-brand bg-wash px-5 py-6">
          <div>
            <h2 className="text-balance text-4xl font-black leading-none tracking-tighter sm:text-5xl">{latest.agencyName} is waiting</h2>
            <p className="mt-2 text-muted">{summary(latest)}</p>
          </div>
          <form action={loadSlotAction}>
            <input type="hidden" name="id" value={latest.id} />
            <input type="hidden" name="name" value={latest.agencyName} />
            <button className={`${buttonClass()} px-8 text-base`}>Continue</button>
            <PressScreen kind="load" headline="{name} reopens" />
          </form>
        </section>
      ) : (
        <section className="border-b border-brand bg-wash px-5 py-6">
          <h2 className="max-w-3xl text-balance text-4xl font-black leading-none tracking-tighter sm:text-5xl">Sign real actors. Book them into films nobody has made yet.</h2>
          <p className="mt-3 text-lg text-muted">Take ten percent, and try not to lose them.</p>
        </section>
      )}

      {others.length ? (
        <ul className="divide-y divide-line border-b border-brand">
          {others.map((saved) => (
            <li key={saved.id} className="flex items-center justify-between gap-3 py-3">
              <div>
                <p className="font-semibold">{saved.agencyName}</p>
                <p className="text-sm text-muted">{summary(saved)}</p>
              </div>
              <form action={loadSlotAction}>
                <input type="hidden" name="id" value={saved.id} />
                <input type="hidden" name="name" value={saved.agencyName} />
                <button className={buttonClass("secondary")}>Continue</button>
                <PressScreen kind="load" headline="{name} reopens" />
              </form>
            </li>
          ))}
        </ul>
      ) : null}

      {backups.length ? (
        <details className="mt-6 border-b border-line pb-4">
          <summary className="cursor-pointer text-sm font-semibold">Restore an automatic backup</summary>
          <BackupList backups={backups} back="/" now={now} />
        </details>
      ) : null}

      <details className="mt-6 border-b border-line pb-4">
        <summary className="cursor-pointer text-sm font-semibold">Restore a save from a backup file</summary>
        <RestoreForm back="/" />
      </details>

      <form action={createGameAction} className="mt-8">
        <h2 className="text-2xl font-black tracking-tight">Open a new agency</h2>
        <div className="mt-4 grid gap-4 sm:grid-cols-[2fr_1fr]">
          <label className="block text-sm font-semibold">
            Agency name
            <input name="name" required minLength={2} defaultValue="Paper Lantern" className="mt-1 w-full px-3 py-2 text-lg font-normal" />
          </label>
          <label className="block text-sm font-semibold">
            Save slot
            <select name="slot" className="mt-1 w-full px-3 py-2 font-normal" defaultValue={String(free)}>
              {[1, 2, 3, 4, 5].map((slot) => (
                <option key={slot} value={slot}>
                  Slot {slot}
                  {bySlot.get(slot) ? ` (replaces ${bySlot.get(slot)!.agencyName})` : " (empty)"}
                </option>
              ))}
            </select>
          </label>
        </div>

        <fieldset className="mt-5">
          <legend className="text-sm font-semibold">Start year</legend>
          <div className="mt-2 grid grid-cols-3 gap-2">
            {ERAS.map(([value, year, copy]) => (
              <label key={value} className={CHOICE}>
                <input type="radio" name="era" value={value} defaultChecked={value === "today"} className="sr-only" />
                <span className="text-2xl font-black tracking-tight">{year}</span>
                <span className="mt-1 block text-muted">{copy}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="mt-5">
          <legend className="text-sm font-semibold">Home city</legend>
          <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-4">
            {CITIES.map((city) => (
              <label key={city.id} className={CHOICE}>
                <input type="radio" name="city" value={city.id} defaultChecked={city.id === "los-angeles"} className="sr-only" />
                <span className="block font-semibold">{city.city}</span>
                <span className="block text-muted">{city.country}</span>
                <span className="mt-2 hidden group-has-[:checked]:block">{city.pros} {city.cons} Tentpole offers: {city.tentpole}.</span>
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="mt-5">
          <legend className="text-sm font-semibold">Game type</legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-3">
            <label className={CHOICE}>
              <input type="radio" name="challenge" value="" defaultChecked className="sr-only" />
              <span className="block font-semibold">Standard</span>
              <span className="block text-muted">Build an agency from nothing, your own way.</span>
            </label>
            {Object.entries(CHALLENGES).map(([id, challenge]) => (
              <label key={id} className={CHOICE}>
                <input type="radio" name="challenge" value={id} className="sr-only" />
                <span className="block font-semibold">{challenge.label}</span>
                <span className="block text-muted">{challenge.pitch} {challenge.goal}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div className="mt-6 flex flex-wrap items-center gap-4">
          <button className={`${buttonClass()} px-8 text-base`}>Start the agency</button>
          <p className="text-sm text-muted">A standard game begins with $400,000 and no clients. Your rivals already have theirs.</p>
        </div>
        <PressScreen kind="start" headline="{name} opens in {city}" cities={cityNames} />
      </form>
    </main>
  );
}
