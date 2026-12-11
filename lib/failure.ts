/**
 * The game's own errors are written for the player. Anything else (database, bug) is logged in full
 * and shown as a plain line with a code that finds it in the host's function logs.
 */
export function describeFailure(error: unknown, now = Date.now()): string {
  const own = error instanceof Error
    && (error.name === "Error" || error.name === "SaveConflictError")
    && !("code" in error)
    && error.message.length > 0
    && error.message.length <= 200
    && !error.message.includes("\n");
  if (own) return (error as Error).message;
  const code = (error as { code?: unknown } | null)?.code;
  const ref = `${typeof code === "string" && /^P\d{4}$/.test(code) ? `${code}-` : ""}${now.toString(36).slice(-5).toUpperCase()}`;
  console.error(`[${ref}]`, error);
  return `That did not go through. Reload to check your save, then try again. (Code ${ref})`;
}
