"use client";

import { Shell } from "@/components/shell";
import { OfficeGate } from "@/lib/local/provider";

/** The masthead and menus, drawn once the open save and the actor list are on the screen. */
export function OfficeShell({ children }: { children: React.ReactNode }) {
  return <OfficeGate>{(active) => <Shell state={active.state} version={active.saveVersion} slotId={active.id}>{children}</Shell>}</OfficeGate>;
}
