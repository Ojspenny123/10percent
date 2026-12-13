/**
 * The game's own errors are written for the player. Anything else (device storage, bug) is logged in full
 * to the browser console and shown as a plain line with a code.
 */
export function describeFailure(error: unknown, now = Date.now()): string {
  const own = error instanceof Error
    && (error.name === "Error" || error.name === "SaveConflictError")
    && !("code" in error)
    && error.message.length > 0
    && error.message.length <= 200
    && !error.message.includes("\n");
  if (own) return (error as Error).message;
  if (error instanceof Error && error.name === "QuotaExceededError") {
    return "This device has no room left to keep the save. Download a backup, then free some space and try again.";
  }
  const code = (error as { code?: unknown } | null)?.code;
  const ref = `${typeof code === "string" && /^P\d{4}$/.test(code) ? `${code}-` : ""}${now.toString(36).slice(-5).toUpperCase()}`;
  console.error(`[${ref}]`, error);
  return `That did not go through. Reload to check your save, then try again. (Code ${ref})`;
}
