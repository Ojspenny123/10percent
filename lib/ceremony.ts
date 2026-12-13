import { LEVEL_NAMES, levelOf } from "@/engine/award-shows";
import type { AwardRecord, GameState } from "@/engine/types";
import { yoursChecker } from "@/lib/awards";

export type Scene = {
  id: string;
  category: string;
  prize: string;
  intro: string;
  nominees: { key: string; name: string; title: string; yours: boolean }[];
  winnerIndex: number;
  outcome: string;
  reaction: string;
  medium: "film" | "tv";
  /** Your client is among the nominees. */
  mine: boolean;
};

export type Ceremony = { opening: string[]; scenes: Scene[] };

const INTROS = [
  "The orchestra settles and the presenters find their mark.",
  "A clip reel plays. The room goes quiet for the names.",
  "Two presenters get through their banter and reach for the card.",
  "The cameras sweep the front tables.",
  "A hush. Someone at the back is still finding their seat.",
];
const WINS = [
  "rises to a standing ovation and thanks the crew first.",
  "looks genuinely stunned, hugs the whole table and just about gets through the speech.",
  "takes the stage, runs well over time, and nobody minds.",
  "keeps it short and gracious, and tips a hat to the other nominees.",
  "holds the statuette up to the balcony as the room cheers.",
];
const PICTURE_WINS = [
  "The producers crowd the stage as the music swells.",
  "Cast and crew pile up the steps together.",
  "The whole front row is on its feet.",
];

const at = <T,>(list: T[], n: number) => list[n % list.length]!;

/** The night told in order, from the saved results. */
export function ceremonyScript(state: GameState, records: AwardRecord[]): Ceremony {
  const first = records[0]!;
  const yours = yoursChecker(state);
  const level = levelOf(first.ceremonyId);
  const inRoom = [...new Set(records.flatMap((r) => r.nominees.filter(yours).map((n) => n.name)))];
  const opening = [
    level === "top"
      ? `The biggest night of the year. The ${first.ceremony} carpet is packed three deep with cameras.`
      : level === "major"
        ? `The ${first.ceremony} are under way, and everyone is watching for clues about the big prizes.`
        : `A relaxed room for the ${first.ceremony}. Good speeches, short queue at the bar.`,
    inRoom.length
      ? `${inRoom.slice(0, 4).join(", ")}${inRoom.length > 4 ? " and more of yours" : ""} ${inRoom.length === 1 ? "is" : "are"} on the carpet. You take your seat.`
      : "Nobody of yours is up tonight. You watch from the cheap seats.",
  ];
  const scenes = records.map((record, index) => {
    const winner = record.nominees[record.winnerIndex]!;
    const person = winner.personId != null || winner.name !== winner.title;
    const mine = record.nominees.some(yours);
    return {
      id: record.id,
      category: record.category,
      prize: LEVEL_NAMES[record.level ?? level],
      intro: index === records.length - 1 ? "The last envelope of the night." : at(INTROS, index),
      winnerIndex: record.winnerIndex,
      nominees: record.nominees.map((nominee, i) => ({ key: `${i}`, name: nominee.name, title: nominee.title === nominee.name ? "" : nominee.title, yours: yours(nominee) })),
      outcome: person ? `${winner.name} ${at(WINS, index)}` : `${winner.name} takes it. ${at(PICTURE_WINS, index)}`,
      medium: record.medium ?? "film",
      mine,
      reaction: yours(winner) ? "That is yours. Your phone will not stop all night." : mine ? "Not this time. Your table applauds politely." : "",
    };
  });
  return { opening, scenes };
}
