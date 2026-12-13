import { book } from "./actions";
import { discard } from "./directing";
import { castFromClient, spawnFilm, spawnSeries } from "./generate";
import { characterName } from "./copy";
import { clamp } from "./people";
import { addWeeks, formatDate, scheduleConflict, shootEnd } from "./schedule";
import type { Catalog, Client, GameState, Project } from "./types";

export const BACKING_COST = 50_000;

/**
 * The agency pays for a small film or a short series with a client in the lead. It is a real
 * project: it shoots, it comes out, it can be judged, and what it earns comes back to the agency.
 */
export function backSmallProject(state: GameState, catalog: Catalog, client: Client, kind: "film" | "series"): string {
  if (state.agency.cash < BACKING_COST) return `You cannot cover the $${BACKING_COST.toLocaleString("en-US")}, so ${client.name}'s ${kind === "film" ? "film" : "series"} did not happen.`;
  const exclude = new Set(state.clients.filter((row) => row.agency === "player").map((row) => row.personId));
  exclude.add(client.personId);
  let project: Project | null = null;
  for (let attempt = 0; attempt < 10 && !project; attempt++) {
    const made = kind === "film"
      ? spawnFilm(state, catalog, { forceTier: "micro-indie", windowFrom: addWeeks(state.date, 4 + attempt * 6), excludePeople: exclude })
      : spawnSeries(state, catalog, { small: true, excludePeople: exclude });
    if (!made) continue;
    if (scheduleConflict(state, client.personId, made.prepStart, shootEnd(made), made.id)) {
      discard(state, made);
      continue;
    }
    project = made;
  }
  if (!project) return `There is no room in ${client.name}'s diary for it, so the money stays in the bank.`;
  const role = kind === "film" ? "Lead" : "Series Regular";
  project.cast = project.cast.filter((member) => !(member.role === role && member.billing === 1));
  const character = characterName(state.rng);
  const fee = kind === "film" ? 25_000 : 6_000 * (project.seasons[0]?.episodes ?? 6);
  project.cast.unshift(castFromClient(client, role, 1, kind === "film" ? fee : Math.round(fee / (project.seasons[0]?.episodes ?? 6)), kind === "film" ? 6 : 0, character));
  project.playerInvolved = true;
  project.openRole = null;
  project.studio = state.agency.name;
  project.backed = { personId: client.personId, amount: BACKING_COST, settled: false };
  book(state, -BACKING_COST, `Backed ${project.title} · ${client.name}`, "production");
  client.stats.buzz = clamp(client.stats.buzz + 8, 1, 99);
  client.loyalty = clamp(client.loyalty + 6, 1, 99);
  const when = formatDate(project.shootStart);
  return `${client.name} leads ${project.title}, a small ${kind === "film" ? "film" : "series"} you paid for. It shoots from ${when} and is on their calendar. What it earns comes back to you.`;
}

/** Once the work is out, the agency gets back what it earned, which may be nothing. */
export function settleBacking(state: GameState, project: Project): void {
  const deal = project.backed;
  if (!deal || deal.settled) return;
  deal.settled = true;
  const season = project.seasons?.[0];
  const label = project.profitLabel;
  const critic = (project.kind === "series" ? season?.criticScore : project.criticScore) ?? 50;
  const multiple = project.kind === "film"
    ? label === "blockbuster" ? 8 : label === "hit" ? 3 : label === "flop" ? 0.3 : label === "bomb" ? 0 : 1.1
    : critic >= 75 ? 4 : critic >= 60 ? 1.6 : critic >= 45 ? 0.6 : 0.2;
  const back = Math.round((deal.amount * multiple) / 1000) * 1000;
  if (back > 0) book(state, back, `Return on ${project.title}`, "film");
  const verdict = multiple >= 3 ? "a big win" : multiple >= 1 ? "its money back and a little more" : "a loss";
  const client = state.clients.find((row) => row.personId === deal.personId);
  if (client && multiple >= 3) {
    client.stats.buzz = clamp(client.stats.buzz + 10, 1, 99);
    client.stats.talent = clamp(client.stats.talent + 2, 1, 99);
  }
  state.inbox.unshift({
    id: `in_${++state.seq}`,
    date: { ...state.date },
    kind: "news",
    title: `${project.title}: you backed it, and it paid ${back > 0 ? `$${back.toLocaleString("en-US")}` : "nothing"}`,
    body: `Your $${deal.amount.toLocaleString("en-US")} bought ${verdict}.`,
    href: `/projects/${project.id}`,
    read: false,
    resolved: false,
  });
  state.lastTurn.push(`${project.title} paid back $${back.toLocaleString("en-US")} on your $${deal.amount.toLocaleString("en-US")}.`);
}
