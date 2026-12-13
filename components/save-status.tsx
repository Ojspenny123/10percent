"use client";

import { usePathname, useSearchParams } from "next/navigation";
import { saveAsAction, saveNowAction } from "@/lib/local/actions";
import { buttonClass } from "@/components/ui";

export function SaveStatus({ lastSaved, up = false }: { lastSaved: string; up?: boolean }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const saveError = params.get("saveError") || "";

  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      <p className="text-xs text-muted">Last saved: {lastSaved}</p>
      <details className="relative">
        <summary className="cursor-pointer list-none text-sm font-semibold underline underline-offset-4">Save and load</summary>
        <div className={`absolute z-30 w-56 rounded-[14px] border border-line bg-white p-3 shadow-lg ${up ? "bottom-full left-0 mb-2" : "right-0 mt-2"}`}>
          <form action={saveNowAction}>
            <input type="hidden" name="back" value={pathname} />
            <button className={`${buttonClass("secondary")} w-full`}>Save now</button>
          </form>
          <form action={saveAsAction} className="mt-2">
            <button className={`${buttonClass("secondary")} w-full`}>Save as new slot</button>
          </form>
          <a href="/game" className={`${buttonClass("secondary")} mt-2 w-full`}>Load game</a>
        </div>
      </details>
      {saveError ? (
        <div className="w-full bg-alert px-3 py-2 text-sm text-accent" role="alert">
          <p>{saveError}</p>
          {/* Reload only: the player repeats whatever did not save. */}
          <a href={pathname} className={`${buttonClass()} mt-2`}>Reload</a>
        </div>
      ) : null}
    </div>
  );
}
