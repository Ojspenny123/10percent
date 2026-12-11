import { advanceWeeks } from "@/engine/turn";
import type { Catalog, GameState } from "@/engine";

/**
 * Plays the weeks in memory and writes the save once. A skip either lands whole or not at all,
 * and a long one costs the database no more than a single week.
 */
export async function advanceAndSave(input: {
  state: GameState;
  version: number;
  weeks: number;
  catalog: Catalog;
  stopOnEvent?: boolean;
  commit: (expectedVersion: number, state: GameState) => Promise<{ saveVersion: number }>;
}): Promise<{ state: GameState; version: number; message: string }> {
  const played = advanceWeeks(input.state, input.catalog, input.weeks, { stopOnEvent: input.stopOnEvent, autoResolveEvents: false });
  const saved = await input.commit(input.version, played.state);
  return { state: played.state, version: saved.saveVersion, message: played.message };
}
