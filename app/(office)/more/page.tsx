"use client";

import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { SECTIONS } from "@/components/nav";
import { useActive } from "@/lib/local/provider";

/** Phone only: Industry and Agency sit behind this tab. */
export default function MorePage() {
  const active = useActive();
  if (!active) redirect("/");
  return (
    <main>
      <PageHeader title="More" />
      {SECTIONS.filter((section) => section.key === "industry" || section.key === "agency").map((section) => (
        <section key={section.key} className="mb-5">
          <h2 className="mb-2 text-lg font-black tracking-tight">{section.name}</h2>
          <ul className="divide-y divide-line rounded-xl border border-line bg-white">
            {section.pages.map(([href, label]) => (
              <li key={href}>
                <Link href={href} className="flex items-center justify-between px-4 py-3.5 text-base font-semibold">
                  {label}
                  <span aria-hidden="true" className="text-muted">›</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </main>
  );
}
