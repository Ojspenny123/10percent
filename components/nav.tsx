"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

/** Five sections. Every office page sits under one of them. */
export const SECTIONS = [
  { name: "Desk", pages: [["/dashboard", "This week"], ["/news", "News"], ["/buzz", "Buzz"]], also: ["/meetings"] },
  { name: "Clients", pages: [["/calendar", "Who is doing what"], ["/roster", "Roster"], ["/contracts", "Contracts"], ["/agents", "Agents"], ["/publicists", "Publicity"], ["/talk", "Talk shows"]], also: ["/actors"] },
  { name: "Talent", pages: [["/talent", "Scouting"], ["/scouts", "Scouts"], ["/directors", "Directors"], ["/rivals", "Rivals"]], also: [] },
  { name: "Deals", pages: [["/offers", "Offers"], ["/pitch", "Pitch for roles"], ["/productions", "Productions"], ["/series", "Series"], ["/charts", "Charts"], ["/awards", "Awards"]], also: ["/projects"] },
  { name: "Agency", pages: [["/agency", "Staff and brands"], ["/finance", "Money"], ["/legacy", "Hall of fame"], ["/office", "Office"], ["/executives", "Executives"], ["/game", "Saves"]], also: [] },
] as const;

function sectionFor(pathname: string) {
  const hit = (href: string) => pathname === href || pathname.startsWith(`${href}/`);
  return SECTIONS.find((section) => section.pages.some(([href]) => hit(href)) || section.also.some(hit)) ?? SECTIONS[0];
}

export function Nav({ decisions, nextHref }: { decisions: number; nextHref: string }) {
  const pathname = usePathname();
  const current = sectionFor(pathname);
  return (
    <>
      <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-20 grid grid-cols-5 border-t-2 border-brand bg-white md:static md:flex md:items-center md:gap-7 md:border-b md:border-t-0">
        {SECTIONS.map((section) => (
          <Link
            key={section.name}
            href={section.pages[0][0]}
            aria-current={section === current ? "page" : undefined}
            className={`py-4 text-center text-xs font-black uppercase tracking-widest md:py-3 md:text-sm ${section === current ? "text-accent" : "text-ink hover:text-accent"}`}
          >
            {section.name}
          </Link>
        ))}
        {decisions > 0 ? (
          <Link href={nextHref} className="ml-auto hidden bg-accent px-4 py-2 text-xs font-black uppercase tracking-widest text-white md:block">
            {decisions} to decide
          </Link>
        ) : null}
      </nav>
      <nav aria-label={`${current.name} pages`} className="flex gap-5 overflow-x-auto border-b border-line py-2 text-sm">
        {current.pages.map(([href, label]) => (
          <Link key={href} href={href} className={`whitespace-nowrap ${pathname.startsWith(href) ? "font-semibold underline decoration-accent decoration-2 underline-offset-8" : "text-muted hover:text-ink"}`}>
            {label}
          </Link>
        ))}
      </nav>
    </>
  );
}
