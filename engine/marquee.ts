/**
 * Who counts as a star when a new game starts.
 *
 * TMDB "popularity" measures this week's page traffic, not fame, so on its own it
 * made Meryl Streep a working actor. These lists set the opening tier instead.
 * Edit them freely: one name per entry, spelled as TMDB spells it.
 */

const list = (text: string) => text.split(",").map((name) => name.trim()).filter(Boolean);

export const ICONS = list(`
Meryl Streep, Tom Hanks, Denzel Washington, Leonardo DiCaprio, Brad Pitt, Tom Cruise, Julia Roberts,
Robert De Niro, Al Pacino, Morgan Freeman, Harrison Ford, Cate Blanchett, Nicole Kidman, Will Smith,
Sandra Bullock, Robert Downey Jr., Angelina Jolie, Johnny Depp, George Clooney, Anthony Hopkins,
Viola Davis, Jack Nicholson, Clint Eastwood, Samuel L. Jackson, Keanu Reeves, Dwayne Johnson
`);

export const STARS = list(`
Margot Robbie, Ryan Gosling, Emma Stone, Jennifer Lawrence, Timothée Chalamet, Zendaya, Christian Bale,
Matt Damon, Scarlett Johansson, Natalie Portman, Amy Adams, Anne Hathaway, Charlize Theron, Hugh Jackman,
Chris Hemsworth, Chris Evans, Ryan Reynolds, Joaquin Phoenix, Jake Gyllenhaal, Cillian Murphy, Tom Hardy,
Emily Blunt, Kate Winslet, Daniel Craig, Idris Elba, Michael B. Jordan, Florence Pugh, Pedro Pascal,
Adam Driver, Michelle Yeoh, Frances McDormand, Olivia Colman, Julianne Moore, Reese Witherspoon,
Jennifer Aniston, Adam Sandler, Jim Carrey, Bruce Willis, Arnold Schwarzenegger, Sylvester Stallone,
Mark Wahlberg, Ben Affleck, Bradley Cooper, Ralph Fiennes, Gary Oldman, Michael Fassbender,
Benedict Cumberbatch, Tom Holland, Chris Pratt, Jason Statham, Vin Diesel, Gal Gadot, Penélope Cruz,
Javier Bardem, Antonio Banderas, Salma Hayek, Halle Berry, Uma Thurman, Sigourney Weaver, Michael Caine,
Judi Dench, Helen Mirren, Jeff Bridges, Kevin Costner, Michael Douglas, Richard Gere, Mel Gibson,
Eddie Murphy, Jamie Foxx, Russell Crowe, Colin Farrell, Ewan McGregor, Liam Neeson, Ian McKellen,
Orlando Bloom, Kristen Stewart, Robert Pattinson, Jenna Ortega, Sydney Sweeney,
Anya Taylor-Joy, Saoirse Ronan, Zoe Saldaña, Mahershala Ali, Daniel Kaluuya, Oscar Isaac,
Andrew Garfield, Austin Butler, Paul Mescal, Jacob Elordi, Glen Powell, Barry Keoghan
`);

export const KNOWN = list(`
Mads Mikkelsen, Rebecca Ferguson, Rami Malek, Lupita Nyong'o, Tom Hiddleston, Henry Cavill, Dev Patel,
John Boyega, Alicia Vikander, Marion Cotillard, Mikey Madison, Ayo Edebiri, Jeremy Allen White,
Mia Goth, Josh O'Connor, Andrew Scott, Carey Mulligan, Claire Foy, Felicity Jones, Emma Watson,
Daniel Radcliffe, Rupert Grint, Millie Bobby Brown, Sadie Sink, Hailee Steinfeld, Elle Fanning,
Dakota Johnson, Dakota Fanning, Chloë Grace Moretz, Shailene Woodley, Ana de Armas, Zoë Kravitz,
Aubrey Plaza, Elizabeth Olsen, Brie Larson, Paul Rudd, Mark Ruffalo, Jeremy Renner, Benicio del Toro,
Willem Dafoe, John Malkovich, Christoph Waltz, Stanley Tucci, Steve Carell, Will Ferrell, Ben Stiller,
Owen Wilson, Jack Black, Seth Rogen, Jonah Hill, Channing Tatum, James McAvoy, Eddie Redmayne,
Josh Brolin, Edward Norton, Matthew McConaughey, Woody Harrelson, Kevin Bacon, Nicolas Cage,
John Travolta, Meg Ryan, Michelle Pfeiffer, Susan Sarandon, Diane Keaton, Jodie Foster, Glenn Close,
Kathy Bates, Jessica Chastain, Rachel McAdams, Mila Kunis, Cameron Diaz, Drew Barrymore, Kate Hudson,
Naomi Watts, Rosamund Pike, Keira Knightley, Helena Bonham Carter, Emma Thompson, Maggie Smith,
Hugh Grant, Colin Firth, Jude Law, Clive Owen, Gerard Butler, James Franco, Joseph Gordon-Levitt,
Shia LaBeouf, Miles Teller, Ansel Elgort, Nicholas Hoult, Aaron Taylor-Johnson, Sebastian Stan,
Anthony Mackie, Chadwick Boseman, Letitia Wright, Awkwafina, Simu Liu, Karen Gillan, Dave Bautista,
John Cena, Jason Momoa, Alan Ritchson, Walton Goggins, Bryan Cranston, Aaron Paul, Bob Odenkirk,
Steven Yeun, Lee Byung-hun, Song Kang-ho, Tony Leung Chiu-wai, Gong Li, Zhang Ziyi, Jackie Chan,
Jet Li, Donnie Yen, Shah Rukh Khan, Aamir Khan, Priyanka Chopra Jonas, Deepika Padukone,
Eva Green, Léa Seydoux, Vincent Cassel, Daniel Brühl, Diane Kruger, Noomi Rapace, Pierce Brosnan,
Kurt Russell, Jessica Alba, Megan Fox, Blake Lively, Selena Gomez, Lady Gaga, Rooney Mara,
Joe Alwyn, Harris Dickinson, Daisy Edgar-Jones, Bill Skarsgård, Alexander Skarsgård,
Stellan Skarsgård, Kingsley Ben-Adir, Regé-Jean Page, Jonathan Bailey, Nicola Coughlan, Kit Connor
`);

export type Standing = "icon" | "star" | "known" | "unlisted";

export const foldName = (name: string) => name.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();

const STANDING = new Map<string, Standing>([
  ...KNOWN.map((name) => [foldName(name), "known"] as const),
  ...STARS.map((name) => [foldName(name), "star"] as const),
  ...ICONS.map((name) => [foldName(name), "icon"] as const),
]);

export function standingFor(name: string): Standing {
  return STANDING.get(foldName(name)) ?? "unlisted";
}

/**
 * The popularity the game uses for casting, rivals, and sorting. Listed stars sit
 * in fixed bands; TMDB's number only breaks ties inside a band.
 */
export function gamePopularity(standing: Standing, tmdbPopularity: number): number {
  const tie = Math.min(60, Math.max(0, tmdbPopularity)) / 6;
  if (standing === "icon") return 100 + tie;
  if (standing === "star") return 82 + tie;
  if (standing === "known") return 42 + tie;
  return Math.min(30, Math.max(0, tmdbPopularity));
}

const COUNTRY_RULES: [RegExp, string][] = [
  [/virgin islands/i, "U.S. Virgin Islands"],
  [/hong ?kong|crown colony/i, "Hong Kong"],
  [/台|taiwan/i, "Taiwan"],
  [/日本|japan|japon/i, "Japan"],
  [/corée du sud|south korea|^korea/i, "South Korea"],
  [/north korea/i, "North Korea"],
  [/china|中国|西安|廊坊|丹东|beijing/i, "China"],
  [/u\.?s\.?a\.?$|^u\.s\.?$|united states|stany zjednoczone|california|new york/i, "USA"],
  [/^uk$|united kingdom|england|scotland|wales|channel islands/i, "UK"],
  [/\[now germany\]/i, "Germany"],
  [/\[now ([^\]]+)\]/i, "$1"],
  [/ussr|soviet|ссср|усср|^russia/i, "Russia"],
  [/türkiye|^turkey/i, "Turkey"],
  [/ελλάδα/i, "Greece"],
  [/مصر/i, "Egypt"],
  [/algérie/i, "Algeria"],
  [/danmark/i, "Denmark"],
  [/andhra pradesh/i, "India"],
  [/british nigeria/i, "Nigeria"],
];

/** Reputation an agency needs before a listed name will sign with it. */
export function reputationNeeded(standing: Standing | undefined): number {
  if (standing === "icon") return 40;
  if (standing === "star") return 22;
  return 0;
}

/** TMDB birthplaces arrive in many spellings and languages. Fold them into one country name. */
export function cleanNationality(raw: string | null): string | null {
  if (!raw) return null;
  const value = raw.replace(/^\s*-+\s*$/, "").trim();
  if (!value) return null;
  for (const [pattern, country] of COUNTRY_RULES) {
    const match = value.match(pattern);
    if (match) return country.startsWith("$") ? match[1]!.trim() : country;
  }
  return value.replace(/[\])]+$/, "").trim() || null;
}

const ENGLISH_MARKETS = new Set(["USA", "UK", "Canada", "Australia", "Ireland", "New Zealand"]);

/** Listed stars count as Hollywood wherever they were born. */
export function isWorldCinema(nationality: string | null, standing: Standing): boolean {
  return standing === "unlisted" && !ENGLISH_MARKETS.has(nationality ?? "");
}
