"use client";

import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { formatDate } from "@/engine";
import { useActive } from "@/lib/local/provider";

export default function NewsPage() {
  const active = useActive();
  if (!active) redirect("/");
  return (
    <main>
      <PageHeader title="Industry news" lede="Headlines from fictional outlets and from whatever your clients just did. None of these are real publications." />
      <section className="mb-5 rounded-[14px] border border-line bg-white p-4">
        <h2 className="font-black tracking-tight text-xl">What buyers want</h2>
        <p className="text-sm text-muted">A multiplier on what a film in each genre opens to. Fashions run for a couple of years.</p>
        <ul className="mt-3 grid grid-cols-2 gap-x-6 gap-y-1 text-sm sm:grid-cols-3">
          {Object.entries(active.state.genreTrends).sort((a, b) => b[1] - a[1]).map(([genre, value]) => {
            const fashion = (active.state.fashions ?? []).find((f) => f.genre === genre);
            return (
              <li key={genre} className="flex items-center justify-between gap-2 border-b border-line py-1">
                <span>{genre}{fashion ? <span className={`ml-1 text-xs font-bold ${fashion.dir > 0 ? "text-brand" : "text-accent"}`}>{fashion.dir > 0 ? "hot" : "cold"}</span> : null}</span>
                <span className="tabular-nums">{value.toFixed(2)}</span>
              </li>
            );
          })}
        </ul>
      </section>
      <ul className="space-y-3">
        {active.state.news.map((item) => (
          <li key={item.id} className="border border-line bg-white p-4">
            <p className="text-xs text-muted">{formatDate(item.date)}</p>
            <h2 className="font-black tracking-tight text-2xl">{item.headline}</h2>
            <p className="mt-1 text-sm text-muted">{item.body}</p>
          </li>
        ))}
        {active.state.news.length === 0 ? <li className="text-sm text-muted">The trades are quiet.</li> : null}
      </ul>
    </main>
  );
}
