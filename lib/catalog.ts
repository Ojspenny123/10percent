import type { Catalog, CatalogPerson, RealCredit } from "@/engine/types";
import { cleanNationality, gamePopularity, standingFor } from "@/engine/marquee";
import { cached } from "@/lib/cached";
import { retryRead } from "@/lib/db-retry";
import { prisma } from "@/lib/prisma";
import { toCatalogPerson } from "@/lib/catalog-person";

export { toCatalogPerson };



async function readCatalog(): Promise<Catalog> {
  const [actors, directors] = await retryRead(() => Promise.all([
    prisma.person.findMany({ where: { department: "Acting", hydrated: true }, orderBy: { popularity: "desc" } }),
    prisma.person.findMany({ where: { department: "Directing", hydrated: true }, orderBy: { popularity: "desc" } }),
  ]));
  return { actors: actors.map(toCatalogPerson), directors: directors.map(toCatalogPerson) };
}

/** About 2,300 people who almost never change. Read once, then shared by every page for ten minutes. */
export const loadCatalog = cached(readCatalog, 10 * 60_000, (catalog) => catalog.actors.length > 0);

export async function dataSummary() {
  const [actors, directors, genres, movies, sampleActors, sampleDirectors, genreRows] = await Promise.all([
    prisma.person.count({ where: { department: "Acting", hydrated: true } }),
    prisma.person.count({ where: { department: "Directing", hydrated: true } }),
    prisma.genre.count(),
    prisma.movieCache.count(),
    prisma.person.findMany({ where: { department: "Acting", hydrated: true }, orderBy: { popularity: "desc" }, take: 12 }),
    prisma.person.findMany({ where: { department: "Directing", hydrated: true }, orderBy: { popularity: "desc" }, take: 8 }),
    prisma.genre.findMany({ orderBy: { name: "asc" } }),
  ]);
  return { actors, directors, genres, movies, sampleActors, sampleDirectors, genreRows };
}
