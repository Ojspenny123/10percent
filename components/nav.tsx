"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";

type Page = readonly [href: string, label: string];
type Section = { name: string; key: string; pages: readonly Page[]; also: readonly string[]; icon: string };

/** Six sections. Every office page sits under one of them. */
export const SECTIONS: readonly Section[] = [
  { name: "Desk", key: "desk", icon: "M4 11.5 12 5l8 6.5V19a1 1 0 0 1-1 1h-4v-5H9v5H5a1 1 0 0 1-1-1z", pages: [["/dashboard", "This week"], ["/news", "News"], ["/buzz", "Buzz"], ["/meetings", "Meetings"]], also: [] },
  { name: "Clients", key: "clients", icon: "M9 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM3.5 19c.5-3.2 2.7-5 5.5-5s5 1.8 5.5 5M17 12a2.4 2.4 0 1 0 0-4.8M16.5 14.2c2.2.2 3.6 1.7 4 4.3", pages: [["/roster", "Roster"], ["/calendar", "Calendar"], ["/contracts", "Contracts"], ["/agents", "Agents"], ["/publicists", "Publicity"], ["/talk", "Talk shows"]], also: ["/actors"] },
  { name: "Talent", key: "talent", icon: "M11 17a6 6 0 1 0 0-12 6 6 0 0 0 0 12zM20 20l-4.2-4.2", pages: [["/talent", "Scouting"], ["/scouts", "Scouts"], ["/directors", "Directors"], ["/writers", "Writers"]], also: [] },
  { name: "Deals", key: "deals", icon: "M4.5 8h15a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1h-15a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1zM9 8V6.5A1.5 1.5 0 0 1 10.5 5h3A1.5 1.5 0 0 1 15 6.5V8M3.5 13h17", pages: [["/offers", "Offers"], ["/pitch", "Pitch for roles"], ["/productions", "Productions"], ["/shows", "Your TV shows"], ["/series", "Series"]], also: ["/projects", "/slate"] },
  { name: "Industry", key: "industry", icon: "M8 4h8v5a4 4 0 0 1-8 0zM8 6H5a3 3 0 0 0 3 4M16 6h3a3 3 0 0 1-3 4M12 13v4M8.5 20h7", pages: [["/awards", "Awards"], ["/charts", "Charts"], ["/rivals", "Rivals"], ["/legacy", "Hall of fame"]], also: [] },
  { name: "Agency", key: "agency", icon: "M4 20V8l8-4 8 4v12M9 20v-5h6v5M9 11h.01M12 11h.01M15 11h.01", pages: [["/finance", "Money"], ["/agency", "Staff and brands"], ["/office", "Office"], ["/executives", "Executives"], ["/game", "Saves"]], also: [] },
];

const hit = (pathname: string, href: string) => pathname === href || pathname.startsWith(`${href}/`);

export function sectionFor(pathname: string): Section | undefined {
  return SECTIONS.find((section) => section.pages.some(([href]) => hit(pathname, href)) || section.also.some((href) => hit(pathname, href)));
}

/** A page can name itself for the last crumb, such as a client or a film. */
let crumb = "";
const listeners = new Set<() => void>();
export function setCrumb(label: string): void {
  if (crumb === label) return;
  crumb = label;
  listeners.forEach((fn) => fn());
}
const subscribe = (fn: () => void) => {
  listeners.add(fn);
  return () => void listeners.delete(fn);
};

export function Crumb({ label }: { label: string }) {
  useEffect(() => {
    setCrumb(label);
    return () => setCrumb("");
  }, [label]);
  return null;
}

function Icon({ d }: { d: string }) {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" className="flex-none">
      <path d={d} />
    </svg>
  );
}

/** Desktop: the six sections down the left edge. */
export function RailLinks({ decisions, nextHref }: { decisions: number; nextHref: string }) {
  const pathname = usePathname();
  const current = sectionFor(pathname);
  return (
    <nav aria-label="Sections" className="flex flex-col gap-1">
      {SECTIONS.map((section) => {
        const on = section === current;
        return (
          <Link
            key={section.key}
            href={section.key === "desk" && decisions > 0 ? nextHref : section.pages[0][0]}
            aria-current={on ? "page" : undefined}
            className={`flex h-11 items-center gap-3 rounded-[10px] px-3 text-[15px] font-semibold ${on ? "bg-wash text-brand-dark shadow-[inset_3px_0_0_var(--color-pop)]" : "text-ink hover:bg-wash/60"}`}
          >
            <Icon d={section.icon} />
            {section.name}
            {section.key === "desk" && decisions > 0 ? <span className="ml-auto min-w-[22px] rounded-full bg-pop px-1.5 text-center text-xs font-bold leading-[22px] text-ink">{decisions}</span> : null}
          </Link>
        );
      })}
    </nav>
  );
}

/** Mobile: four sections and More, which holds Industry and Agency. */
export function TabBar({ decisions }: { decisions: number }) {
  const pathname = usePathname();
  const current = sectionFor(pathname);
  const tabs = [
    ...SECTIONS.slice(0, 4).map((section) => ({ key: section.key, name: section.name, href: section.pages[0][0], icon: section.icon, on: section === current })),
    { key: "more", name: "More", href: "/more", icon: "M6 12h.01M12 12h.01M18 12h.01", on: current?.key === "industry" || current?.key === "agency" || pathname === "/more" },
  ];
  return (
    <nav aria-label="Sections" className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-white md:hidden">
      {tabs.map((tab) => (
        <Link key={tab.key} href={tab.href} aria-current={tab.on ? "page" : undefined} className={`relative flex h-[62px] flex-col items-center justify-center gap-1 text-xs font-semibold ${tab.on ? "bg-wash text-brand-dark shadow-[inset_0_3px_0_var(--color-pop)]" : "text-muted"}`}>
          <Icon d={tab.icon} />
          {tab.name}
          {tab.key === "desk" && decisions > 0 ? <span className="absolute right-[26%] top-1.5 min-w-[18px] rounded-full bg-pop px-1 text-center text-[11px] font-bold leading-[18px] text-ink">{decisions}</span> : null}
        </Link>
      ))}
    </nav>
  );
}

/** Pages that hang off a listed page: where "back" goes. */
const PARENTS: Record<string, Page> = { "/actors": ["/roster", "Roster"], "/projects": ["/productions", "Productions"], "/slate": ["/productions", "Productions"] };

/** Section › Page › Item, each but the last a link. */
export function Breadcrumbs() {
  const pathname = usePathname();
  const last = useSyncExternalStore(subscribe, () => crumb, () => "");
  const section = sectionFor(pathname);
  if (pathname === "/more") return <Trail items={[{ label: "More" }]} />;
  if (!section) return null;
  const listed = section.pages.find(([href]) => hit(pathname, href));
  const parent = listed ?? Object.entries(PARENTS).find(([prefix]) => hit(pathname, prefix))?.[1];
  const items: { label: string; href?: string }[] = [{ label: section.name, href: section.pages[0][0] }];
  const here = listed ? pathname === listed[0] : false;
  if (parent) items.push({ label: parent[1], href: here && !last ? undefined : parent[0] });
  if (last && !(here && last === parent?.[1])) items.push({ label: last });
  else if (!here && !last && listed) items.push({ label: "Details" });
  items[items.length - 1] = { label: items[items.length - 1]!.label };
  return <Trail items={items} />;
}

function Trail({ items }: { items: { label: string; href?: string }[] }) {
  return (
    <nav aria-label="Breadcrumb" className="flex min-h-5 flex-wrap items-center gap-x-2 text-[13px]">
      {items.map((item, index) => (
        <span key={`${item.label}-${index}`} className="flex items-center gap-2">
          {index > 0 ? <span aria-hidden="true" className="text-muted">›</span> : null}
          {item.href ? (
            <Link href={item.href} className="font-medium text-brand underline underline-offset-4">{item.label}</Link>
          ) : (
            <span aria-current="page" className="font-bold text-ink">{item.label}</span>
          )}
        </span>
      ))}
    </nav>
  );
}

/** The other pages in this section, as tabs under the breadcrumbs. */
export function SectionTabs() {
  const pathname = usePathname();
  const current = sectionFor(pathname);
  if (!current) return null;
  return (
    <nav aria-label={`${current.name} pages`} className="-mx-4 flex gap-6 overflow-x-auto px-4 md:mx-0 md:px-0">
      {current.pages.map(([href, label]) => {
        const on = hit(pathname, href);
        return (
          <Link key={href} href={href} aria-current={on ? "page" : undefined} className={`flex h-10 flex-none items-center whitespace-nowrap text-[15px] font-semibold ${on ? "text-brand-dark shadow-[inset_0_-3px_0_var(--color-pop)]" : "text-muted hover:text-ink"}`}>
            {label}
          </Link>
        );
      })}
    </nav>
  );
}
