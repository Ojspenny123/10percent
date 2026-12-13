import type { GameState } from "@/engine/types";
import { parseState } from "@/lib/parse-state";

const NOT_A_BACKUP = "That file is not a Ten Percent backup.";
const MAX_TEXT = 80_000_000;

async function pipe(data: Uint8Array, stream: CompressionStream | DecompressionStream): Promise<Uint8Array> {
  const out = new Response(new Blob([data as BlobPart]).stream().pipeThrough(stream as unknown as TransformStream<Uint8Array, Uint8Array>));
  return new Uint8Array(await out.arrayBuffer());
}

export async function gzip(text: string): Promise<Uint8Array> {
  return pipe(new TextEncoder().encode(text), new CompressionStream("gzip"));
}

export async function gunzip(data: Uint8Array): Promise<string> {
  const bytes = await pipe(data, new DecompressionStream("gzip"));
  if (bytes.length > MAX_TEXT) throw new Error(NOT_A_BACKUP);
  return new TextDecoder().decode(bytes);
}

/** The text of a backup file around a save that is already JSON. Same layout the server version wrote. */
export function backupText(stateJson: string): string {
  return `{"game":"ten-percent","format":1,"state":${stateJson}}`;
}

export async function encodeBackupFile(state: GameState): Promise<Uint8Array> {
  return gzip(backupText(JSON.stringify(state)));
}

/** Reads a backup, zipped or not (some browsers unzip downloads on their own). */
export async function decodeBackupFile(file: Uint8Array): Promise<GameState> {
  let data: { game?: unknown; state?: unknown };
  try {
    const zipped = file[0] === 0x1f && file[1] === 0x8b;
    const text = zipped ? await gunzip(file) : new TextDecoder().decode(file);
    data = JSON.parse(text);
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

/** Hands the browser a file to keep. */
export function downloadFile(name: string, bytes: Uint8Array): void {
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/gzip" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
