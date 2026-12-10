import { CEREMONIES } from "./constants";
import { takings } from "./box-office";
import { yourWins } from "./records";
import { absWeek } from "./schedule";
import type { GameDate, GameState } from "./types";

/**
 * Invented fan reaction to your clients' work. It is worked out from the save,
 * never stored, and only ever talks about the work, not anyone's private life.
 */
export type Post = { id: string; handle: string; text: string; date: GameDate; likes: number; href: string };

const HANDLES = ["@reelnotes", "@lastrowliz", "@popcorn_ledger", "@framebyframe", "@matinee_mo", "@credits_roll", "@the_late_showing", "@boxofficebea", "@subtitles_on", "@opening_wknd", "@spoilerfree_sam", "@aisle_seat"];

const LINES = {
  hit: ["{title} is packed. Could not get a seat until the late showing.", "Saw {title} twice. {name} carries it.", "{name} in {title}. That is it, that is the post.", "Whoever cast {name} in {title} deserves a raise."],
  good: ["{title} is better than the trailer let on. {name} is great.", "Quietly loved {title}.", "{name} does something really lovely in {title}."],
  mixed: ["{title} is fine. {name} is the best thing in it.", "Mixed on {title}. Good first hour.", "I wanted a bit more from {title}."],
  weak: ["Empty screen for {title} tonight.", "{title} did not work for me. Next one, {name}.", "{name} deserved a better script than {title}."],
  cast: ["{name} joining {title}? I am in.", "Putting {title} in the diary now that {name} is on it.", "{title} just got more interesting."],
  award: ["{name} WINS. Deserved for {title}.", "Crying at {name}'s win.", "Finally some silverware for {name}."],
};

function hash(text: string): number {
  let value = 2166136261;
  for (let i = 0; i < text.length; i++) value = Math.imul(value ^ text.charCodeAt(i), 16777619);
  return value >>> 0;
}

function post(key: string, kind: keyof typeof LINES, name: string, title: string, date: GameDate, scale: number, href: string): Post {
  const seed = hash(key);
  const lines = LINES[kind];
  return {
    id: key,
    handle: HANDLES[seed % HANDLES.length]!,
    text: lines[(seed >>> 8) % lines.length]!.replaceAll("{name}", name).replaceAll("{title}", title),
    date,
    likes: Math.round(scale * (20 + (seed % 400))),
    href,
  };
}

export function buzzFeed(state: GameState, weeks = 12): Post[] {
  const now = absWeek(state.date);
  const recent = (date: GameDate) => absWeek(date) <= now && now - absWeek(date) < weeks;
  const posts: Post[] = [];
  for (const project of state.projects) {
    if (project.cancelled || project.historical) continue;
    const mine = project.cast.filter((member) => member.isPlayerClient && !member.writtenOut).slice(0, 3);
    for (const member of mine) {
      const key = `${project.id}:${member.personId}`;
      const href = `/projects/${project.id}`;
      if (recent(project.release) && project.criticScore != null) {
        const score = ((project.audienceScore ?? project.criticScore) + project.criticScore) / 2;
        const kind = score >= 78 ? "hit" : score >= 62 ? "good" : score >= 45 ? "mixed" : "weak";
        const scale = 1 + Math.min(40, takings(project, state.date).total / 10_000_000);
        posts.push(post(`${key}:a`, kind, member.name, project.title, project.release, scale, href));
        posts.push(post(`${key}:b`, kind, member.name, project.title, project.release, scale / 2, href));
      } else if (absWeek(project.release) > now) {
        posts.push(post(`${key}:cast`, "cast", member.name, project.title, state.date, 2, href));
      }
    }
  }
  for (const { award, winner } of yourWins(state)) {
    const week = CEREMONIES.find((row) => row.id === award.ceremonyId)?.week ?? 1;
    const date = { year: award.year, week };
    if (recent(date)) posts.push(post(`${award.id}:win`, "award", winner.name, winner.title, date, 25, `/awards/night?c=${award.ceremonyId}&y=${award.year}`));
  }
  return posts.sort((a, b) => absWeek(b.date) - absWeek(a.date) || hash(a.id) - hash(b.id)).slice(0, 40);
}
