import { mkdirSync, writeFileSync } from "node:fs";
import { loadLocalEnv } from "../lib/env";

loadLocalEnv();

/**
 * Writes the actor and director list to public/catalog.json, so devices download a plain file
 * from the CDN and the live site never needs the database to start a game.
 */
async function main() {
  const { loadCatalog } = await import("../lib/catalog");
  const catalog = await loadCatalog();
  if (catalog.actors.length < 500 || catalog.directors.length < 20) {
    throw new Error(`The catalog looks incomplete (${catalog.actors.length} actors, ${catalog.directors.length} directors).`);
  }
  mkdirSync("public", { recursive: true });
  writeFileSync("public/catalog.json", JSON.stringify(catalog));
  console.log(`Wrote public/catalog.json: ${catalog.actors.length} actors, ${catalog.directors.length} directors.`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
