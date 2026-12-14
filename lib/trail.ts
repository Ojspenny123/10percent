/**
 * A small trail of what happened on this device, for fixing problems.
 * It stays in this browser. Nothing here is sent anywhere. The player can read it, copy it and clear it.
 */
export type TrailName =
  | "boot_started"
  | "app_ready"
  | "boot_failed"
  | "career_started"
  | "decision_committed"
  | "week_committed"
  | "save_succeeded"
  | "save_failed"
  | "goal_completed";

export type TrailEvent = { id: string; name: TrailName; at: string; detail?: string };

const KEY = "tenpercent.trail.v1";
const KEEP = 200;

type Store = Pick<Storage, "getItem" | "setItem" | "removeItem">;

function store(): Store | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
}

export function readTrail(from: Store | null = store()): TrailEvent[] {
  try {
    const raw = from?.getItem(KEY);
    const parsed = raw ? (JSON.parse(raw) as unknown) : [];
    return Array.isArray(parsed) ? (parsed as TrailEvent[]) : [];
  } catch {
    return [];
  }
}

/** Adds one event. An event with an id already in the trail is ignored, so retries never double count. Never throws. */
export function recordEvent(name: TrailName, detail?: string, id?: string, to: Store | null = store()): void {
  try {
    if (!to) return;
    const trail = readTrail(to);
    const eventId = id ?? `${name}:${Date.now()}:${Math.random().toString(36).slice(2, 7)}`;
    if (trail.some((row) => row.id === eventId)) return;
    trail.push({ id: eventId, name, at: new Date().toISOString(), ...(detail ? { detail: detail.slice(0, 160) } : {}) });
    to.setItem(KEY, JSON.stringify(trail.slice(-KEEP)));
  } catch {
    // A full disk must never break the game.
  }
}

export function clearTrail(from: Store | null = store()): void {
  try {
    from?.removeItem(KEY);
  } catch {
    // nothing to do
  }
}

export function summariseTrail(events: TrailEvent[]): Record<string, number> {
  const counts: Record<string, number> = {};
  for (const row of events) counts[row.name] = (counts[row.name] ?? 0) + 1;
  return counts;
}
