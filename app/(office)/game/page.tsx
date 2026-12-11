import { deleteSlotAction, loadSlotAction, saveAsAction, saveNowAction } from "@/lib/actions";
import { RestoreForm } from "@/components/restore-form";
import { BackupList } from "@/components/backup-list";
import { buttonClass, Card, FlashBanner, PageHeader } from "@/components/ui";
import { formatDate, money } from "@/lib/format";
import { listBackups, listSummaries, readSlot } from "@/lib/game";
import { savedLabel } from "@/lib/save-diff";
import { APP_COMMIT, APP_DEPLOYED_AT, APP_VERSION, WHATS_NEW } from "@/lib/version";
import { redirect } from "next/navigation";

export const dynamic = "force-dynamic";

export default async function GamePage({ searchParams }: { searchParams: Promise<{ notice?: string; error?: string }> }) {
  const params = await searchParams;
  const active = await readSlot();
  if (!active) redirect("/");
  const slots = await listSummaries();
  const backups = await listBackups();
  const now = Date.now();
  return (
    <main>
      <PageHeader title="Game" lede={`Ten Percent v${APP_VERSION}${APP_COMMIT ? ` · ${APP_COMMIT}` : ""}${APP_DEPLOYED_AT ? ` · ${APP_DEPLOYED_AT.slice(0, 16).replace("T", " ")} UTC` : ""}. The open slot is saved each time you move time on, and the game keeps its own backups as you play.`} />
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
            <article key={slot.id} className={`border px-4 py-4 ${current ? "border-brand bg-wash" : "border-line bg-white"}`}>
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
                  <a href={`/api/save/export?id=${slot.id}`} download className={buttonClass("secondary")}>Download backup</a>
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
