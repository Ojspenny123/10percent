import { PressScreen } from "@/components/press";
import { buttonClass } from "@/components/ui";
import { restoreAutoBackupAction } from "@/lib/local/actions";
import { formatDate, money } from "@/lib/format";
import type { BackupSummary } from "@/lib/local/types";
import { DownloadButton } from "@/components/download-button";
import { savedLabel } from "@/lib/save-diff";

const WHY = { auto: "Taken while playing", deleted: "Slot deleted", replaced: "Slot replaced", imported: "Copied over from the old server" } as const;

export function BackupList({ backups, back, now }: { backups: BackupSummary[]; back: "/" | "/game"; now: number }) {
  if (!backups.length) return <p className="mt-3 text-sm text-muted">None yet. One is taken the next time the game saves.</p>;
  return (
    <ul className="mt-3 divide-y divide-line">
      {backups.map((backup) => (
        <li key={backup.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div>
            <p className="font-medium">{backup.agencyName}, {formatDate({ year: backup.year, week: backup.week })}</p>
            <p className="text-sm text-muted">
              {WHY[backup.reason]} · slot {backup.slot} · {money(backup.cash)} · {backup.roster} on the roster · {savedLabel(backup.createdAt, now).replace("Saved", "Kept")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <form action={restoreAutoBackupAction}>
              <input type="hidden" name="back" value={back} />
              <input type="hidden" name="id" value={backup.id} />
              <button className={buttonClass("secondary")}>Restore to a free slot</button>
              <PressScreen kind="load" headline="Restoring your save" />
            </form>
            <DownloadButton backupId={backup.id} label="Download" />
          </div>
        </li>
      ))}
    </ul>
  );
}
