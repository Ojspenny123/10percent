import { cookies } from "next/headers";
import { backupName, encodeBackup } from "@/lib/backup";
import { SLOT_COOKIE } from "@/lib/game";
import { loadSlot, readBackup } from "@/lib/persist";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const params = new URL(request.url).searchParams;
  const backupId = params.get("backup");
  let file: { agencyName: string; year: number; week: number; data: Buffer } | null = null;
  if (backupId) {
    file = await readBackup(backupId);
  } else {
    const id = params.get("id") || (await cookies()).get(SLOT_COOKIE)?.value;
    const loaded = id ? await loadSlot(id) : null;
    if (loaded) file = { agencyName: loaded.agencyName, year: loaded.year, week: loaded.week, data: encodeBackup(loaded.state) };
  }
  if (!file) return new Response("That save is gone.", { status: 404 });
  const name = backupName(file.agencyName, file.year, file.week);
  return new Response(new Uint8Array(file.data), {
    headers: {
      "Content-Type": "application/gzip",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
