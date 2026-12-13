"use client";

import { useState } from "react";
import { buttonClass } from "@/components/ui";
import { backupName, downloadFile } from "@/lib/local/file";
import { exportSlot, readBackup } from "@/lib/local/store";
import { markDownloaded } from "@/lib/local/reminder";

/** Saves a backup file to the device's downloads. Works from a slot or from an automatic backup. */
export function DownloadButton({ slotId, backupId, label, secondary = true }: { slotId?: string; backupId?: string; label: string; secondary?: boolean }) {
  const [problem, setProblem] = useState("");
  async function run() {
    setProblem("");
    try {
      const file = backupId ? await readBackup(backupId) : slotId ? await exportSlot(slotId) : null;
      if (!file) {
        setProblem("That save is gone.");
        return;
      }
      downloadFile(backupName(file.agencyName, file.year, file.week), file.data);
      markDownloaded();
    } catch (error) {
      console.error("[download]", error);
      setProblem("The file could not be made. Try again.");
    }
  }
  return (
    <>
      <button type="button" onClick={run} className={buttonClass(secondary ? "secondary" : undefined)}>
        {label}
      </button>
      {problem ? <span role="alert" className="text-sm text-accent">{problem}</span> : null}
    </>
  );
}
