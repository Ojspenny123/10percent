/** Saves live on this device only, so the game nudges the player to keep a file copy now and then. */
const KEY = "tenpercent_last_backup_file";
const SEEN = "tenpercent_first_seen";
export const REMIND_AFTER_MS = 14 * 24 * 60 * 60_000;

export function markDownloaded(now = Date.now()): void {
  try {
    localStorage.setItem(KEY, String(now));
  } catch {
    // Not kept: the reminder just stays on.
  }
}

function read(key: string): number | null {
  try {
    const value = Number(localStorage.getItem(key));
    return Number.isFinite(value) && value > 0 ? value : null;
  } catch {
    return null;
  }
}

/** True when the player has never kept a file copy, or not for two weeks. */
export function dueForBackup(now = Date.now()): boolean {
  const last = read(KEY);
  if (last) return now - last > REMIND_AFTER_MS;
  let started = read(SEEN);
  if (!started) {
    started = now;
    try {
      localStorage.setItem(SEEN, String(now));
    } catch {
      // Ignored.
    }
  }
  return now - started > REMIND_AFTER_MS;
}
