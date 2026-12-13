"use client";

import { deleteSlotAction, loadSlotAction, saveAsAction, saveNowAction } from "@/lib/local/actions";
import { RestoreForm } from "@/components/restore-form";
import { BackupList } from "@/components/backup-list";
import { buttonClass, Card, FlashBanner, PageHeader } from "@/components/ui";
import { formatDate, money } from "@/lib/format";
import { savedLabel } from "@/lib/save-diff";
import { APP_COMMIT, APP_DEPLOYED_AT, APP_VERSION, WHATS_NEW } from "@/lib/version";
import { redirect } from "next/navigation";
import { useActive, useBackups, useQuery, useSlots } from "@/lib/local/provider";
import { DownloadButton } from "@/components/download-button";
import { Edition } from "@/components/press";

export default function GamePage() {
  const params = useQuery() as { notice?: string; error?: string };
  const active = useActive();
  if (!active) redirect("/");
  const slotRows = useSlots();
  const backupRows = useBackups();
  if (!slotRows || !backupRows) return <Edition kind="open" quick headline="Opening the office" />;
  const slots = slotRows;
  const backups = backupRows;
  const now = Date.now();
  return (
    <main>
      <PageHeader title="Game" lede={`Ten Percent v${APP_VERSION}${APP_COMMIT ? ` · ${APP_COMMIT}` : ""}${APP_DEPLOYED_AT ? ` · ${APP_DEPLOYED_AT.slice(0, 16).replace("T", " ")} UTC` : ""}. Saves are kept on this device, in this browser. The open slot is saved each time you move time on, and the game keeps its own backups as you play. Download a backup file now and then, because clearing the browser data would delete the saves.`} />
      <Card className="mb-6">
        <h2 className="font-black tracking-tight text-2xl">What is new in v{APP_VERSION}</h2>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-sm">
          {WHATS_NEW.map((line) => <li key={line}>{line}</li>)}
        </ul>
      </Card>
      <FlashBanner notice={params.notice} error={params.error} />
      <div className="mb-6 flex flex-wrap gap-2">
        <form action={saveNowAction}>
          <input type="hidden" name="back" value="/game" />
          <button className={buttonClass()}>Save now</button>
        </form>
        <form action={saveAsAction}>
          <button className={buttonClass("secondary")}>Save as new slot</button>
        </form>
      </div>
      <div className="space-y-3">
        {slots.map((slot) => {
          const current = slot.id === active.id;
          return (
            <article key={slot.id} className={`rounded-[14px] border px-4 py-4 ${current ? "border-brand bg-wash" : "border-line bg-white"}`}>
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-medium">{slot.agencyName} {current ? "· open slot" : ""}</p>
                  <p className="text-sm text-muted">Slot {slot.slot} · {slot.era === "today" ? "2026" : slot.era.replace("0s", "5")} start · {formatDate({ year: slot.year, week: slot.week })}</p>
                  <p className="text-sm text-muted">{money(slot.cash)} · {slot.roster} on the roster · {savedLabel(slot.savedAt, now)}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  {current ? null : (
                    <form action={loadSlotAction}>
                      <input type="hidden" name="id" value={slot.id} />
                      <button className={buttonClass()}>Load game</button>
                    </form>
                  )}
                  <DownloadButton slotId={slot.id} label="Download backup" />
                  <form action={deleteSlotAction}>
                    <input type="hidden" name="id" value={slot.id} />
                    <button className={buttonClass("danger")}>Delete slot</button>
                  </form>
                </div>
              </div>
            </article>
          );
        })}
      </div>
      <section className="mt-6">
        <h2 className="text-2xl font-black tracking-tight">Automatic backups</h2>
        <BackupList backups={backups} back="/game" now={now} />
      </section>
      <section className="mt-6">
        <h2 className="text-2xl font-black tracking-tight">Restore a backup file</h2>
        <RestoreForm back="/game" />
      </section>
    </main>
  );
}
