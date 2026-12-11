/**
 * Caps how long one connection attempt waits. With the read retries this stays well inside the
 * host's 60 second limit, so a sleeping database ends in a page and not an endless wait.
 */
export function boundedDatabaseUrl(raw: string | undefined): string | undefined {
  if (!raw || !/^postgres(ql)?:\/\//.test(raw)) return raw;
  try {
    const url = new URL(raw);
    url.searchParams.set("connect_timeout", "10");
    return url.toString();
  } catch {
    return raw;
  }
}
