/** Invented young actors: a few arrive every year, and scouts can dig out more. */
import { int, next, pick, type RngState } from "./rng";
import type { CatalogPerson, GameState } from "./types";

/** Invented people are numbered from here, well clear of real TMDB ids. */
export const INVENTED_FROM = 900_000_000;

export const SCOUT_PLACES = [
  { id: "london", name: "London drama schools", nationality: "United Kingdom", cost: 25_000, names: "uk" },
  { id: "newyork", name: "New York conservatoires", nationality: "USA", cost: 30_000, names: "us" },
  { id: "lagos", name: "Lagos", nationality: "Nigeria", cost: 18_000, names: "ng" },
  { id: "seoul", name: "Seoul", nationality: "South Korea", cost: 22_000, names: "kr" },
  { id: "mumbai", name: "Mumbai", nationality: "India", cost: 18_000, names: "in" },
  { id: "saopaulo", name: "São Paulo", nationality: "Brazil", cost: 18_000, names: "br" },
  { id: "paris", name: "Paris", nationality: "France", cost: 22_000, names: "fr" },
  { id: "sydney", name: "Sydney", nationality: "Australia", cost: 22_000, names: "au" },
] as const;

export const NAMES: Record<string, { first: [string[], string[]]; last: string[] }> = {
  uk: { first: [["Imogen", "Freya", "Niamh", "Tamsin", "Orla"], ["Alfie", "Rory", "Callum", "Idris", "Jude"]], last: ["Ashcombe", "Merriweather", "Penhallow", "Okafor-Lyle", "Thackray", "Vale"] },
  us: { first: [["Marisol", "Harper", "Delaney", "Zuri", "Quinn"], ["Dashiell", "Teo", "Booker", "Anders", "Cruz"]], last: ["Vandersloot", "Okonkwo-Hayes", "Larkspur", "Bellweather", "Ostrander", "Quill"] },
  ng: { first: [["Adaeze", "Temiloluwa", "Chiamaka", "Ife"], ["Chidubem", "Olumide", "Tobenna", "Femi"]], last: ["Adebayo-Cole", "Nwachukwu", "Ogunleye", "Eze-Martins", "Balogun"] },
  kr: { first: [["Seo-yeon", "Ha-eun", "Ji-woo", "Yu-na"], ["Min-jae", "Do-yun", "Si-woo", "Tae-oh"]], last: ["Han", "Seong", "Baek", "Nam", "Ryu"] },
  in: { first: [["Anika", "Ishani", "Meher", "Tara"], ["Vivaan", "Arhaan", "Kabir", "Neel"]], last: ["Raghavan", "Bhattacharya", "Sahgal", "Kulkarni", "Anand"] },
  br: { first: [["Luiza", "Iara", "Manuela", "Bia"], ["Caio", "Davi", "Otávio", "Raul"]], last: ["Albuquerque", "Seixas", "Moreira-Lins", "Tavares", "Brandão"] },
  fr: { first: [["Manon", "Solène", "Anaïs", "Léonie"], ["Gaspard", "Timothée", "Aurèle", "Naïm"]], last: ["Delaunay", "Vasseur", "Lemaire-Diop", "Courtois", "Bessac"] },
  au: { first: [["Matilda", "Kirra", "Indi", "Skye"], ["Lachlan", "Darcy", "Koa", "Banjo"]], last: ["Hollingworth", "McAllister", "Te Rangi", "Kerrigan", "Moss"] },
};

const GENRES = ["Drama", "Comedy", "Action", "Thriller", "Horror", "Romance", "Sci-Fi", "Crime"];

export function inventActor(state: GameState, rng: RngState, placeId: string, gift = 0): CatalogPerson {
  const place = SCOUT_PLACES.find((row) => row.id === placeId) ?? SCOUT_PLACES[0]!;
  const bank = NAMES[place.names]!;
  const gender = next(rng) < 0.5 ? 1 : 2;
  const taken = new Set((state.newcomers ?? []).map((person) => person.name));
  let name = "";
  for (let tries = 0; tries < 30 && (!name || taken.has(name)); tries++) name = `${pick(rng, bank.first[gender - 1]!)} ${pick(rng, bank.last)}`;
  const first = pick(rng, GENRES);
  const second = pick(rng, GENRES.filter((genre) => genre !== first));
  state.invented = (state.invented ?? 0) + 1;
  const person: CatalogPerson = {
    id: INVENTED_FROM + state.invented,
    name,
    department: "Acting",
    profilePath: null,
    birthday: `${state.date.year - int(rng, 19, 25)}-0${int(rng, 1, 9)}-15`,
    deathday: null,
    gender,
    popularity: int(rng, 2, 7),
    nationality: place.nationality,
    placeOfBirth: null,
    creditCount: int(rng, 1, 5),
    avgRating: 6 + int(rng, 0, 18) / 10,
    genreMix: { [first]: 3, [second]: 2 },
    knownFor: [],
    standing: "unlisted",
    joined: state.date.year,
    gift,
  };
  state.newcomers = [...(state.newcomers ?? []), person];
  return person;
}
