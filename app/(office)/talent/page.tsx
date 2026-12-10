import Link from "next/link";
import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { CompareActors } from "@/components/compare-actors";
import { Portrait } from "@/components/portrait";
import { Empty, Kicker, MediumMark, PageHeader, buttonClass } from "@/components/ui";
import { ageOn, fameFromStar, homeMarket, isEligible, livingCatalog, openingProfile, preferredGenres, seedStats } from "@/engine";
import { foldName, reputationNeeded } from "@/engine/marquee";
import { genderLabel } from "@/engine/people";
import { shortlistAction, signAction } from "@/lib/actions";
import { loadCatalog } from "@/lib/catalog";
import { readSlot } from "@/lib/game";
import { CHIPS, matchesChip } from "@/lib/scouting";
import { SHORTLIST_COOKIE, parseShortlist } from "@/lib/shortlist";

export const dynamic = "force-dynamic";

const PAGE_SIZE = 24;

export default async function TalentPage({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const params = await searchParams;
  const active = await readSlot();
  if (!active) redirect("/");
  const { state } = active;
  const catalog = await loadCatalog();
  const shortlist = parseShortlist((await cookies()).get(SHORTLIST_COOKIE)?.value);
  const signed = new Map(state.clients.map((client) => [client.personId, client]));
  const chip = params.chip || "";
  const compared = (params.compare ?? "").split(",").map(Number).filter(Boolean).slice(0, 3);
  const ageMin = Number(params.ageMin || 0);
  const ageMax = Number(params.ageMax || 100);

  const everyone = livingCatalog(state, catalog).actors
    .filter((actor) => isEligible(actor, state.era, state.date.year))
    .map((actor) => {
      const client = signed.get(actor.id);
      const fame = client?.fame ?? fameFromStar(seedStats(actor).stats.starPower, 0);
      return {
        id: actor.id,
        actor,
        fame,
        rating: actor.avgRating,
        nationality: actor.nationality,
        standing: actor.standing ?? ("unlisted" as const),
        genres: preferredGenres(actor.genreMix),
        age: ageOn(actor.birthday, state.date),
        agency: client?.agency ?? (state.rivals.some((rival) => rival.notableIds?.includes(actor.id)) ? ("rival" as const) : ("unsigned" as const)),
        profile: client ? { medium: client.medium, filmStar: client.filmStar, tvStar: client.tvStar } : openingProfile(actor, state.date.year),
      };
    });

  const rows = everyone
    .filter((row) => {
      if (!matchesChip(chip, row, shortlist)) return false;
      if (params.q && !foldName(row.actor.name).includes(foldName(params.q))) return false;
      if (params.gender && String(row.actor.gender) !== params.gender) return false;
      if (params.nationality && row.nationality !== params.nationality) return false;
      if (params.genre && !row.genres.includes(params.genre)) return false;
      if (params.fame && row.fame !== params.fame) return false;
      if (params.medium && row.profile.medium !== params.medium) return false;
      if (params.agency && row.agency !== params.agency) return false;
      if (row.age != null && (row.age < ageMin || row.age > ageMax)) return false;
      return true;
    })
    .sort((a, b) => {
      if (params.sort === "name") return a.actor.name.localeCompare(b.actor.name);
      if (params.sort === "age") return (a.age ?? 0) - (b.age ?? 0);
      return b.actor.popularity - a.actor.popularity;
    });

  const pages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const page = Math.min(pages, Math.max(1, Number(params.page || 1)));
  const slice = rows.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const nations = [...new Set(everyone.map((row) => row.nationality).filter((value): value is string => Boolean(value)))].sort();
  const picked = everyone.find((row) => String(row.id) === params.sign && row.agency !== "player");
  const filtersOpen = ["gender", "nationality", "genre", "fame", "medium", "agency", "ageMin", "ageMax"].some((key) => params[key]);
  const here = href(params, {});

  return (
    <main>
      <PageHeader title="Scouting" lede={`${rows.length.toLocaleString("en-US")} actors. Tap a filter, then sign or shortlist.`} />
      <div className="mb-4 flex flex-wrap gap-2">
        {CHIPS.map(([id, label]) => (
          <Link key={id} href={href({ compare: params.compare }, chip === id ? {} : { chip: id })} aria-pressed={chip === id} className={`border px-3 py-1.5 text-sm font-semibold ${chip === id ? "border-brand bg-brand text-white" : "border-brand hover:bg-wash"}`}>
            {label}
            {id === "shortlist" && shortlist.length ? ` (${shortlist.length})` : ""}
          </Link>
        ))}
      </div>
      <form className="mb-6 border-y border-line py-3 text-sm" action="/talent">
        {chip ? <input type="hidden" name="chip" value={chip} /> : null}
        {params.compare ? <input type="hidden" name="compare" value={params.compare} /> : null}
        <div className="flex flex-wrap gap-2">
          <input name="q" defaultValue={params.q || ""} placeholder="Search by name" className="min-w-0 flex-1 px-3" aria-label="Search by name" />
          <select name="sort" defaultValue={params.sort || "popularity"} className="px-2" aria-label="Sort">
            <option value="popularity">Biggest first</option>
            <option value="name">Name</option>
            <option value="age">Youngest first</option>
          </select>
          <button className={buttonClass()}>Search</button>
        </div>
        <details className="mt-2" open={filtersOpen}>
          <summary className="cursor-pointer font-semibold underline underline-offset-4">More filters</summary>
          <div className="mt-3 grid gap-2 sm:grid-cols-4">
            <Select name="fame" label="Any fame" value={params.fame} options={["Unknown", "Working", "Known", "A-list", "Icon"].map((v) => [v, v])} />
            <Select name="medium" label="Film, TV or both" value={params.medium} options={["Film", "TV", "Both"].map((v) => [v, v])} />
            <Select name="genre" label="Any genre" value={params.genre} options={["Drama", "Comedy", "Action", "Thriller", "Horror", "Romance", "Sci-Fi", "Crime"].map((v) => [v, v])} />
            <Select name="agency" label="Any agency" value={params.agency} options={[["unsigned", "Unsigned"], ["player", "Signed here"], ["rival", "With a rival"]]} />
            <Select name="gender" label="Any gender" value={params.gender} options={[["1", "Female"], ["2", "Male"], ["3", "Non-binary"], ["0", "Unspecified"]]} />
            <Select name="nationality" label="Any country" value={params.nationality} options={nations.map((v) => [v, v])} />
            <input name="ageMin" type="number" min={18} defaultValue={params.ageMin || ""} placeholder="Age from" aria-label="Age from" className="px-3" />
            <input name="ageMax" type="number" min={18} defaultValue={params.ageMax || ""} placeholder="Age to" aria-label="Age to" className="px-3" />
          </div>
        </details>
      </form>

      <CompareActors
        rows={compared.map((id) => everyone.find((row) => row.id === id)).filter((row) => row !== undefined).map((row) => ({ id: row.id, name: row.actor.name, fame: row.fame, age: row.age, nationality: row.nationality, genres: row.genres, film: row.profile.filmStar, tv: row.profile.tvStar, stats: signed.get(row.id)?.stats ?? seedStats(row.actor).stats, need: reputationNeeded(row.standing), removeHref: href(params, { compare: compared.filter((id) => id !== row.id).join(",") }) }))}
        clearHref={href(params, { compare: "" })}
      />

      <div className={picked ? "grid gap-6 lg:grid-cols-[minmax(0,1fr)_18rem]" : ""}>
        {picked ? (
          <aside className="h-fit border-2 border-brand p-4 lg:sticky lg:top-4 lg:order-2">
            <Kicker>{picked.agency === "rival" ? "Poach" : "Offer representation"}</Kicker>
            <h2 className="mt-1 text-2xl font-black tracking-tight">{picked.actor.name}</h2>
            <p className="text-sm text-muted">
              {picked.fame} · {picked.age ?? "?"} · {picked.nationality ?? "Unknown"}
            </p>
            <form action={signAction} className="mt-4 space-y-3 text-sm">
              <input type="hidden" name="personId" value={picked.id} />
              <input type="hidden" name="back" value={`/actors/${picked.id}`} />
              <label className="block">
                Your commission (%)
                <input name="commission" type="number" min={5} max={20} defaultValue={10} className="mt-1 w-full px-2" />
              </label>
              <label className="block">
                Years
                <input name="years" type="number" min={1} max={5} defaultValue={2} className="mt-1 w-full px-2" />
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="exclusive" defaultChecked /> Exclusive
              </label>
              <label className="flex items-center gap-2">
                <input type="checkbox" name="exitClause" defaultChecked /> They can leave early (exit clause)
              </label>
              <button className={`${buttonClass()} w-full`}>{picked.agency === "rival" ? "Try to poach" : "Send the offer"}</button>
              <p className="text-xs text-muted">Bigger names will not accept a high commission.</p>
              <Link href={here} className="block text-xs underline underline-offset-4">
                Close
              </Link>
            </form>
          </aside>
        ) : null}
        {slice.length === 0 ? (
          <Empty title="Nobody matches" body={chip === "shortlist" ? "Tap Shortlist on any actor to keep them here." : "Loosen a filter and try again."} href="/talent" action="Clear filters" />
        ) : (
          <ul className={`grid grid-cols-2 gap-x-4 gap-y-6 md:grid-cols-3 ${picked ? "" : "xl:grid-cols-4"}`}>
            {slice.map((row) => (
              <li key={row.id} className="flex flex-col border-t-2 border-brand pt-2">
                <Link href={`/actors/${row.id}`} className="block aspect-[2/3] overflow-hidden bg-wash">
                  <Portrait path={row.actor.profilePath} name={row.actor.name} />
                </Link>
                <Link href={`/actors/${row.id}`} className="mt-2 font-black leading-tight hover:text-accent">
                  {row.actor.name}
                </Link>
                <p className="text-xs text-muted">
                  <span className="font-semibold text-ink">{row.fame}</span> · {genderLabel(row.actor.gender)} · {row.age ?? "?"} · {row.nationality ?? "Unknown"} · {homeMarket(row.nationality, state.agency.cityId)}
                </p>
                <div className="mt-1">
                  <MediumMark medium={row.profile.medium} film={row.profile.filmStar} tv={row.profile.tvStar} />
                </div>
                <p className="text-xs text-muted">{row.genres.join(", ")}</p>
                <div className="mt-auto flex flex-wrap items-center gap-3 pt-2 text-sm">
                  {row.agency === "player" ? (
                    <span className="font-semibold text-good">Your client</span>
                  ) : state.agency.reputation < reputationNeeded(row.standing) ? (
                    <span className="text-xs font-semibold text-muted">Needs reputation {reputationNeeded(row.standing)}</span>
                  ) : (
                    <Link href={href(params, { sign: String(row.id) })} className="border border-brand bg-brand px-3 py-1.5 font-semibold text-white">
                      {row.agency === "rival" ? "Poach" : "Sign"}
                    </Link>
                  )}
                  {compared.includes(row.id) ? (
                    <Link href={href(params, { compare: compared.filter((id) => id !== row.id).join(",") })} className="font-semibold underline underline-offset-4" scroll={false}>✓ Comparing</Link>
                  ) : compared.length < 3 ? (
                    <Link href={href(params, { compare: [...compared, row.id].join(",") })} className="underline underline-offset-4" scroll={false}>Compare</Link>
                  ) : null}
                  <form action={shortlistAction}>
                    <input type="hidden" name="personId" value={row.id} />
                    <input type="hidden" name="back" value={here} />
                    <button className="underline underline-offset-4">{shortlist.includes(row.id) ? "★ Shortlisted" : "☆ Shortlist"}</button>
                  </form>
                </div>
                {row.agency === "rival" ? <p className="mt-1 text-xs text-warn">With a rival agency</p> : null}
              </li>
            ))}
          </ul>
        )}
      </div>
      <div className="mt-8 flex items-center justify-between border-t border-line pt-3 text-sm">
        <p className="text-muted">
          Page {page} of {pages}
        </p>
        <div className="flex gap-4 font-semibold">
          {page > 1 ? <Link href={href(params, { page: String(page - 1) })}>← Previous</Link> : null}
          {page < pages ? <Link href={href(params, { page: String(page + 1) })}>Next →</Link> : null}
        </div>
      </div>
    </main>
  );
}

function Select({ name, label, value, options }: { name: string; label: string; value: string | undefined; options: string[][] }) {
  return (
    <select name={name} defaultValue={value || ""} className="px-2" aria-label={label}>
      <option value="">{label}</option>
      {options.map(([id, text]) => (
        <option key={id} value={id}>
          {text}
        </option>
      ))}
    </select>
  );
}

/** The current search with changes applied. The signing panel never carries over. */
function href(params: Record<string, string | undefined>, changes: Record<string, string>): string {
  const search = new URLSearchParams();
  for (const [key, value] of Object.entries({ ...params, sign: undefined, ...changes })) {
    if (value && !["notice", "error", "warn", "saveError", "saveKind"].includes(key)) search.set(key, value);
  }
  const query = search.toString();
  return query ? `/talent?${query}` : "/talent";
}
