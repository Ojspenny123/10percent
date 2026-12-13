import { listSummaries } from "@/lib/persist";

export const dynamic = "force-dynamic";

/** Saves made before they moved onto devices. Only read, so a player can copy them across once. */
export async function GET() {
  try {
    return Response.json(await listSummaries(), { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[legacy-slots]", error);
    return new Response("[]", { status: 503, headers: { "Content-Type": "application/json" } });
  }
}
