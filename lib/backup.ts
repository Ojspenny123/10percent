import { gunzipSync, gzipSync } from "node:zlib";
import type { GameState } from "@/engine/types";
import { parseState } from "@/lib/parse-state";

const NOT_A_BACKUP = "That file is not a Ten Percent backup.";

/** One save as a small file the player can keep. */
export function encodeBackup(state: GameState): Buffer {
  return gzipSync(JSON.stringify({ game: "ten-percent", format: 1, state }));
}

/** Reads a backup, zipped or not (some browsers unzip downloads on their own). */
export function decodeBackup(file: Buffer): GameState {
  let data: { game?: unknown; state?: unknown };
  try {
    const zipped = file[0] === 0x1f && file[1] === 0x8b;
    const text = zipped ? gunzipSync(file, { maxOutputLength: 50_000_000 }) : file;
    data = JSON.parse(text.toString("utf8"));
  } catch {
    throw new Error(NOT_A_BACKUP);
  }
  if (data?.game !== "ten-percent") throw new Error(NOT_A_BACKUP);
  return parseState(data.state);
}

export function backupName(agency: string, year: number, week: number): string {
  const slug = agency.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "agency";
  return `${slug}-${year}-week-${week}.json.gz`;
}
