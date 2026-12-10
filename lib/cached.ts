/** Keeps one slow, rarely changing read in memory for a while. Failures and empty results are not kept. */
export function cached<T>(load: () => Promise<T>, ttlMs: number, keep: (value: T) => boolean = () => true, now: () => number = Date.now) {
  let held: { value: Promise<T>; until: number } | null = null;
  return (): Promise<T> => {
    if (held && now() < held.until) return held.value;
    const value = load();
    const entry = { value, until: now() + ttlMs };
    held = entry;
    const forget = () => {
      if (held === entry) held = null;
    };
    value.then((result) => {
      if (!keep(result)) forget();
    }, forget);
    return value;
  };
}
