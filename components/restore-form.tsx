import { PressScreen } from "@/components/press";
import { buttonClass } from "@/components/ui";
import { restoreBackupAction } from "@/lib/local/actions";

export function RestoreForm({ back }: { back: "/" | "/game" }) {
  return (
    <form action={restoreBackupAction} className="mt-3 flex flex-wrap items-end gap-3">
      <input type="hidden" name="back" value={back} />
      <label className="block text-sm font-semibold">
        Backup file
        <input type="file" name="backup" required accept=".gz,.json,application/gzip,application/json" className="mt-1 block w-full max-w-xs px-2 py-1 font-normal" />
      </label>
      <button className={buttonClass("secondary")}>Restore it</button>
      <p className="w-full text-sm text-muted">It goes into a free slot. Your other saves are not touched.</p>
      <PressScreen kind="load" headline="Restoring your save" />
    </form>
  );
}
