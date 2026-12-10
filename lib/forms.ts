/** Reading form posts. Anything can be posted to a server action, so nothing is trusted as typed. */

export function optionalNumber(form: FormData, key: string, min: number, max: number): number | undefined {
  const raw = form.get(key);
  if (typeof raw !== "string" || raw.trim() === "") return undefined;
  const value = Number(raw);
  if (!Number.isFinite(value)) return undefined;
  return Math.min(max, Math.max(min, value));
}

export function number(form: FormData, key: string, fallback: number, min: number, max: number): number {
  return optionalNumber(form, key, min, max) ?? fallback;
}

export function oneOf<T extends string>(form: FormData, key: string, allowed: readonly T[], fallback: T): T {
  const raw = String(form.get(key) ?? "");
  return (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback;
}

/** Only ever redirect to a page of this game. */
export function safePath(value: unknown, fallback: string): string {
  const path = typeof value === "string" ? value : "";
  return path.startsWith("/") && !path.startsWith("//") && !path.includes("\\") ? path : fallback;
}
