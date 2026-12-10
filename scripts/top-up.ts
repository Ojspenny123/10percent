import { loadLocalEnv } from "../lib/env";

loadLocalEnv();

async function main() {
  const { topUpStars } = await import("../lib/seed/run");
  const { notFound } = await topUpStars();
  if (notFound.length) console.log(`Not found on TMDB: ${notFound.join(", ")}`);
}

main().then(
  () => process.exit(0),
  (error) => {
    console.error(error instanceof Error ? error.message : error);
    process.exit(1);
  },
);
