import { gzipSync } from "node:zlib";
import { loadCatalog } from "@/lib/catalog";
import { cached } from "@/lib/cached";

export const dynamic = "force-dynamic";

/** The only thing the game still asks the server for: the actors and directors. Devices keep their own copy. */
const packed = cached(async () => gzipSync(JSON.stringify(await loadCatalog())), 10 * 60_000, (bytes) => bytes.length > 1000);

export async function GET() {
  try {
    const bytes = await packed();
    return new Response(new Uint8Array(bytes), {
      headers: {
        "Content-Type": "application/json",
        "Content-Encoding": "gzip",
        "Cache-Control": "public, max-age=300",
      },
    });
  } catch (error) {
    console.error("[catalog]", error);
    return new Response("The actor list is not available right now.", { status: 503 });
  }
}
