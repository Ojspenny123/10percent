import { parseShortlist } from "@/lib/shortlist";

const KEY = "tenpercent_shortlist";

export function readShortlist(): number[] {
  try {
    return parseShortlist(localStorage.getItem(KEY) ?? undefined);
  } catch {
    return [];
  }
}

export function writeShortlist(list: number[]): void {
  try {
    localStorage.setItem(KEY, list.join("."));
  } catch {
    // Storage blocked: the shortlist just does not stick.
  }
}
