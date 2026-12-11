"use client";

import { useEffect } from "react";
import { usePathname, useSearchParams } from "next/navigation";
import { saveAsAction, saveNowAction } from "@/lib/actions";
import { buttonClass } from "@/components/ui";

export function SaveStatus({ lastSaved, version }: { lastSaved: string; version: number }) {
  const params = useSearchParams();
  const pathname = usePathname();
  const saveError = params.get("saveError") || "";

  useEffect(() => {
    (window as Window & { __TEN_VERSION?: string }).__TEN_VERSION = String(version);
  }, [version]);

  return (
    <div className="flex flex-wrap items-center justify-end gap-3">
      <p className="text-xs text-muted">Last saved: {lastSaved}</p>
      <details className="relative">
        <summary className="cursor-pointer list-none text-sm font-semibold underline underline-offset-4">Save and load</summary>
        <div className="absolute right-0 z-30 mt-2 w-56 border-2 border-brand bg-white p-3">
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
