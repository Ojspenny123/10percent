import Link from "next/link";
import { redirect } from "next/navigation";
import { PageHeader } from "@/components/ui";
import { buzzFeed, formatDate } from "@/engine";
import { readSlot } from "@/lib/game";

export const dynamic = "force-dynamic";

export default async function BuzzPage() {
  const active = await readSlot();
  if (!active) redirect("/");
  const posts = buzzFeed(active.state);
  return (
    <main className="max-w-2xl">
      <PageHeader title="Buzz" lede="What invented fans are saying about your clients' work." />
      {posts.length === 0 ? <p className="text-sm text-muted">Quiet so far. Book a client into something and people will talk.</p> : null}
      <ul className="divide-y divide-line">
        {posts.map((item) => (
          <li key={item.id} className="py-3">
            <p className="text-sm"><strong>{item.handle}</strong> <span className="text-muted">{formatDate(item.date)}</span></p>
            <Link href={item.href} className="mt-1 block hover:text-accent">{item.text}</Link>
            <p className="mt-1 text-xs text-muted">{item.likes.toLocaleString("en-GB")} likes</p>
          </li>
        ))}
      </ul>
    </main>
  );
}
