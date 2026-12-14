"use client";

import { redirect } from "next/navigation";
import { Empty, PageHeader, Panel } from "@/components/ui";
import { formatDate } from "@/lib/format";
import { useActive } from "@/lib/local/provider";

const LABEL = { offer: "Accepted", decline: "Declined", expired: "Expired", sign: "Signed", renew: "Renewed" } as const;

export default function HistoryPage() {
  const active = useActive();
  if (!active) redirect("/");
  const log = active.state.decisionLog ?? [];
  return (
    <main>
      <PageHeader title="Decision history" lede="Each choice you made, what you had a hand in, and what was down to luck. The latest 200 are kept." />
      {log.length === 0 ? <Empty title="Nothing yet" body="Accept, decline or sign someone and it appears here." href="/offers" action="Open offers" /> : (
        <ul className="space-y-3">
          {log.map((row) => (
            <li key={row.id}>
              <Panel title={<>{row.title} <span className="ml-1 text-sm font-normal text-muted">{LABEL[row.kind]}, {formatDate(row.date)}</span></>}>
                <p className="text-sm font-semibold">{row.choice}</p>
                <div className="mt-2 grid gap-3 text-sm sm:grid-cols-2">
                  <div><p className="text-muted">You controlled</p><ul className="list-disc pl-5">{row.controllable.map((item) => <li key={item}>{item}</li>)}</ul></div>
                  <div><p className="text-muted">Luck</p>{row.chance.length ? <ul className="list-disc pl-5">{row.chance.map((item) => <li key={item}>{item}</li>)}</ul> : <p>Nothing left to chance.</p>}</div>
                </div>
              </Panel>
            </li>
          ))}
        </ul>
      )}
    </main>
  );
}
