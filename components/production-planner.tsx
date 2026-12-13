import Link from "next/link";
import { buttonClass } from "@/components/ui";
import { SOONEST, LATEST, absWeek, actorBusy, attachedDiaries, canMoveDates, clashAt, directorBusy, firstOpenStart, formatDate, fromAbs, marketFee, moveFee, productionWindow, shortDate } from "@/engine";
import type { Client, GameState, Production } from "@/engine/types";
import { castAction, shootDatesAction } from "@/lib/local/actions";
import { monthHeadings } from "@/lib/calendar";
import { money } from "@/lib/format";

type Person = { personId: number; name: string; client: Client; yours: boolean };

function MoveButton({ id, start, label, primary = false }: { id: string; start: number; label: string; primary?: boolean }) {
  return (
    <form action={shootDatesAction}>
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="start" value={start} />
      <button className={buttonClass(primary ? "primary" : "secondary")}>{label}</button>
    </form>
  );
}

/** One cell per week: booked, inside your shoot, or both. */
function Strip({ busy, from, count, start, end, own = false }: { busy: Map<number, string>; from: number; count: number; start: number; end: number; own?: boolean }) {
  return (
    <div className="grid gap-px" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
      {Array.from({ length: count }, (_, index) => {
        const abs = from + index;
        const inside = abs >= start && abs <= end;
        const title = busy.get(abs);
        const look = own && inside ? "bg-brand" : title ? (inside ? "bg-accent" : "bg-muted") : inside ? "bg-pop/30" : "bg-wash";
        const text = `${shortDate(fromAbs(abs))}: ${own && inside ? "your shoot" : title ? title : "free"}`;
        return <span key={abs} title={text} className={`h-6 ${look}`} />;
      })}
    </div>
  );
}

export function ProductionPlanner({ state, production, outsiders, find }: { state: GameState; production: Production; outsiders: Person[]; find: string }) {
  const window = productionWindow(state, production);
  const now = absWeek(state.date);
  const start = absWeek(window.shootStart);
  const prep = absWeek(window.prepStart);
  const end = absWeek(window.finish);
  const count = Math.min(LATEST + 20, Math.max(52, end - now + 12));
  const movable = canMoveDates(state, production);
  const packaging = production.stage === "packaging";
  const attached = attachedDiaries(state, production);
  const open = firstOpenStart(state, attached, window.weeks);
  const fee = moveFee(production);
  const blocked = production.cast.filter((member) => clashAt(actorBusy(state, member.personId, production), start, window.weeks));

  const clients = state.clients
    .filter((client) => client.agency === "player" && client.contract)
    .map((client) => ({ personId: client.personId, name: client.name, client, yours: true }));
  const onPicture = new Set(production.cast.map((member) => member.personId));
  const cast: Person[] = production.cast.map((member) => ({
    personId: member.personId,
    name: member.name,
    yours: clients.some((row) => row.personId === member.personId),
    client: (clients.find((row) => row.personId === member.personId) ?? outsiders.find((row) => row.personId === member.personId))?.client ?? clients[0]?.client ?? outsiders[0]!.client,
  }));
  const others = [...clients, ...outsiders].filter((row) => !onPicture.has(row.personId));
  const headings = monthHeadings(now, count);

  const row = (person: Person) => {
    const busy = actorBusy(state, person.personId, production);
    const clash = clashAt(busy, start, window.weeks);
    const mine = onPicture.has(person.personId);
    const diaries = mine ? attached : [...attached, busy];
    const fits = clash ? (firstOpenStart(state, diaries, window.weeks, Math.max(now + SOONEST, start)) ?? firstOpenStart(state, diaries, window.weeks)) : null;
    const rate = (role: "Lead" | "Co-lead" | "Supporting") => marketFee(person.client, role, production.tier, production.genre);
    const market = rate("Lead");
    return (
      <li key={person.personId} className="border-b border-line py-3">
        <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
          <p>
            <Link href={`/actors/${person.personId}`} className="font-semibold hover:text-accent">{person.name}</Link>
            <span className="ml-2 text-xs text-muted">{person.yours ? "Your client" : "Outside actor"}{mine ? ", on this picture" : `, about ${money(market)} as lead`}</span>
          </p>
          <p className={`font-semibold ${clash ? "text-accent" : "text-good"}`}>{clash ? `Busy: ${clash}` : "Free for your dates"}</p>
        </div>
        <div className="mt-1 overflow-x-auto"><div className="min-w-[36rem]"><Strip busy={busy} from={now} count={count} start={prep} end={end} /></div></div>
        <div className="mt-2 flex flex-wrap items-end gap-2 text-sm">
          {clash && movable ? (fits != null ? <MoveButton id={production.id} start={fits} label={`Move shoot to ${formatDate(fromAbs(fits))}`} /> : <span className="text-muted">No gap in the next two years.</span>) : null}
          {!clash && !mine && packaging ? (
            <form action={castAction} className="flex flex-wrap items-end gap-2">
              <input type="hidden" name="id" value={production.id} />
              <input type="hidden" name="personId" value={person.personId} />
              <label>Role
                <select name="role" className="ml-1 border border-line px-2 py-1">
                  {(production.cast.some((member) => member.role === "Lead") ? (["Co-lead", "Supporting"] as const) : (["Lead", "Co-lead", "Supporting"] as const)).map((role) => (
                    <option key={role} value={role}>{role}, {money(rate(role))}</option>
                  ))}
                </select>
              </label>
              <label>Your offer
                <input name="fee" type="number" min={5000} step={1000} placeholder="market rate" className="ml-1 w-36 border border-line px-2 py-1" />
              </label>
              <button className={buttonClass()}>Cast them</button>
            </form>
          ) : null}
        </div>
      </li>
    );
  };

  return (
    <section className="space-y-4">
      <div className="border-2 border-brand bg-white p-4">
        <h2 className="text-xl font-black tracking-tight">Shoot dates</h2>
        <p className="mt-1 text-sm">
          Prep from <strong>{formatDate(window.prepStart)}</strong>, shoots <strong>{formatDate(window.shootStart)}</strong> to <strong>{formatDate(window.finish)}</strong>.
        </p>
        {blocked.length ? <p className="mt-2 bg-alert px-3 py-2 text-sm">{blocked.map((member) => member.name).join(" and ")} can no longer make these dates.</p> : null}
        {movable ? (
          <>
            <form action={shootDatesAction} className="mt-3 flex flex-wrap items-end gap-2 text-sm">
              <input type="hidden" name="id" value={production.id} />
              <label>Shoot starts
                <select name="start" defaultValue={start} className="mt-1 block border border-line px-2 py-1">
                  {Array.from({ length: LATEST - SOONEST + 1 }, (_, index) => now + SOONEST + index).map((abs) => (
                    <option key={abs} value={abs}>{formatDate(fromAbs(abs))}{attached.every((busy) => !clashAt(busy, abs, window.weeks)) ? "" : " (clash)"}</option>
                  ))}
                </select>
              </label>
              {packaging ? (
                <label>Weeks
                  <input name="weeks" type="number" min={3} max={18} defaultValue={window.weeks} className="mt-1 block w-20 border border-line px-2 py-1" />
                </label>
              ) : null}
              <button className={buttonClass()}>Set dates</button>
            </form>
            <div className="mt-2 flex flex-wrap gap-2">
              {start - 4 >= now + SOONEST ? <MoveButton id={production.id} start={start - 4} label="4 weeks earlier" /> : null}
              {start + 4 <= now + LATEST ? <MoveButton id={production.id} start={start + 4} label="4 weeks later" /> : null}
              {open != null && open !== start && attached.length ? <MoveButton id={production.id} start={open} label={`First date everyone is free: ${formatDate(fromAbs(open))}`} /> : null}
            </div>
            {fee ? <p className="mt-2 text-xs text-muted">The money is locked in, so each move costs {money(fee)}.</p> : null}
          </>
        ) : (
          <p className="mt-2 text-sm text-muted">Prep has started, so the dates are fixed.</p>
        )}
      </div>

      <div id="cast" className="scroll-mt-4 bg-white p-4">
        <h2 className="text-xl font-black tracking-tight">Who is free</h2>
        <ul className="mt-2 flex flex-wrap gap-3 text-xs">
          <li className="flex items-center gap-1.5"><span className="inline-block size-3 bg-brand" />Your shoot</li>
          <li className="flex items-center gap-1.5"><span className="inline-block size-3 bg-pop/30" />Free during your shoot</li>
          <li className="flex items-center gap-1.5"><span className="inline-block size-3 bg-accent" />Clash</li>
          <li className="flex items-center gap-1.5"><span className="inline-block size-3 bg-muted" />Booked elsewhere</li>
        </ul>
        <div className="mt-3 overflow-x-auto">
          <div className="min-w-[36rem]">
            <div className="grid text-xs text-muted" style={{ gridTemplateColumns: `repeat(${count}, minmax(0, 1fr))` }}>
              {headings.map((heading, index) => <span key={index} style={{ gridColumn: `span ${heading.span}` }} className="overflow-hidden border-l border-line pl-0.5">{heading.span > 2 ? heading.label : ""}</span>)}
            </div>
            <Strip busy={new Map()} from={now} count={count} start={prep} end={end} own />
          </div>
        </div>
        {production.directorId ? (
          <div className="border-b border-line py-3 text-sm">
            <p className="flex flex-wrap justify-between gap-2">
              <span className="font-semibold">{production.directorName} <span className="text-xs font-normal text-muted">Director</span></span>
              {clashAt(directorBusy(state, production.directorId, production), start, window.weeks) ? <span className="font-semibold text-accent">Also on {clashAt(directorBusy(state, production.directorId, production), start, window.weeks)}</span> : <span className="font-semibold text-good">Free for your dates</span>}
            </p>
            <div className="mt-1 overflow-x-auto"><div className="min-w-[36rem]"><Strip busy={directorBusy(state, production.directorId, production)} from={now} count={count} start={prep} end={end} /></div></div>
          </div>
        ) : null}
        <ul>{cast.map(row)}</ul>
        {packaging ? (
          <>
            <p className="mt-3 text-sm text-muted">Paying a client under 75% of market costs loyalty. Outside actors will not go below 90% of market.</p>
            <ul>{others.map(row)}</ul>
            <form className="mt-3 flex flex-wrap gap-2 text-sm" action={`/productions/${production.id}`}>
              <input name="find" defaultValue={find} placeholder="Find an outside actor by name" aria-label="Find an outside actor by name" className="min-w-0 flex-1 border border-line px-3 py-2" />
              <button className={buttonClass("secondary")}>Check their diary</button>
            </form>
          </>
        ) : null}
      </div>
    </section>
  );
}
