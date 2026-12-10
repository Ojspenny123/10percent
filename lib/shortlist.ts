export const SHORTLIST_COOKIE = "tenpercent_shortlist";

const LIMIT = 40;

export function parseShortlist(value: string | undefined): number[] {
  return (value ?? "")
    .split(".")
    .map(Number)
    .filter((id) => Number.isInteger(id) && id > 0)
    .slice(0, LIMIT);
}

/** Adds the id to the front, or removes it if it is already there. */
export function toggleShortlist(list: number[], id: number): number[] {
  if (!Number.isInteger(id) || id <= 0) return list;
  return list.includes(id) ? list.filter((item) => item !== id) : [id, ...list].slice(0, LIMIT);
}
