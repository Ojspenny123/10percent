import type { GameState } from "@/engine/types";

export type SlotSummary = {
  id: string;
  slot: number;
  agencyName: string;
  era: string;
  year: number;
  week: number;
  cash: number;
  roster: number;
  savedAt: string;
};

export type LoadedSlot = SlotSummary & { name: string; saveVersion: number; state: GameState };

/** "auto" is a rolling copy taken while playing. The rest are copies of a slot that was removed or replaced. */
export type BackupReason = "auto" | "deleted" | "replaced" | "imported";

export type BackupSummary = {
  id: string;
  slotId: string;
  slot: number;
  reason: BackupReason;
  agencyName: string;
  year: number;
  week: number;
  cash: number;
  roster: number;
  createdAt: string;
};
