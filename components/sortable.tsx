"use client";

import { useMemo, useState } from "react";

type Dir = "desc" | "asc";

/** Sorts by a number; rows with no figure always sit at the bottom. */
export function sortRows<T>(rows: T[], pick: (row: T) => number | null, dir: Dir): T[] {
  const sign = dir === "desc" ? -1 : 1;
  return [...rows].sort((a, b) => {
    const x = pick(a);
    const y = pick(b);
    if (x == null && y == null) return 0;
    if (x == null) return 1;
    if (y == null) return -1;
    return (x - y) * sign;
  });
}

/** Click a column header to sort high to low, again for low to high, a third time to go back. */
export function useSortable<T>(rows: T[], picks: Record<string, (row: T) => number | null>) {
  const [sort, setSort] = useState<{ key: string; dir: Dir } | null>(null);
  const sorted = useMemo(() => {
    if (!sort) return rows;
    return sortRows(rows, picks[sort.key]!, sort.dir);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, sort]);
  const click = (key: string) => setSort((now) => (!now || now.key !== key ? { key, dir: "desc" } : now.dir === "desc" ? { key, dir: "asc" } : null));
  const head = (key: string, label: string, className: string) => (
    <th className={className} aria-sort={sort?.key === key ? (sort.dir === "desc" ? "descending" : "ascending") : "none"}>
      <button type="button" onClick={() => click(key)} className="inline-flex items-center gap-1 font-semibold hover:text-accent" title="Sort by this column">
        {label}
        <span aria-hidden className={sort?.key === key ? "text-brand" : "text-line"}>{sort?.key === key ? (sort.dir === "desc" ? "▼" : "▲") : "↕"}</span>
      </button>
    </th>
  );
  return { rows: sorted, head };
}
