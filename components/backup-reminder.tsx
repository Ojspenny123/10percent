"use client";

import { useState } from "react";
import { DownloadButton } from "@/components/download-button";
import { dueForBackup } from "@/lib/local/reminder";

/** Saves live on this device, so now and then the game asks for a file copy to keep somewhere safe. */
export function BackupReminder({ slotId }: { slotId: string }) {
  const [due] = useState(() => dueForBackup());
  const [hidden, setHidden] = useState(false);
  if (!due || hidden) return null;
  return (
    <div className="mb-5 flex flex-wrap items-center justify-between gap-x-4 gap-y-2 border-l-4 border-pop bg-wash px-4 py-2 text-sm">
      <p>Your saves are kept on this device only. Download a backup file so a cleared browser cannot take them.</p>
      <div className="flex items-center gap-3">
        <span onClickCapture={() => window.setTimeout(() => setHidden(true), 800)}>
          <DownloadButton slotId={slotId} label="Download backup" />
        </span>
        <button type="button" onClick={() => setHidden(true)} className="text-xs text-muted underline underline-offset-4">
          Later
        </button>
      </div>
    </div>
  );
}
