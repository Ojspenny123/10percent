import { backupName, encodeBackup } from "@/lib/backup";
import { loadSlot } from "@/lib/persist";

export const dynamic = "force-dynamic";

/** Saves made before they moved onto devices, read once so a device can copy them across. */
export async function GET(request: Request) {
  const id = new URL(request.url).searchParams.get("id");
  const loaded = id ? await loadSlot(id) : null;
  if (!loaded) return new Response("That save is gone.", { status: 404 });
  const name = backupName(loaded.agencyName, loaded.year, loaded.week);
  return new Response(new Uint8Array(encodeBackup(loaded.state)), {
    headers: {
      "Content-Type": "application/gzip",
      "Content-Disposition": `attachment; filename="${name}"`,
      "Cache-Control": "no-store",
    },
  });
}
