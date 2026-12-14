import type { ReactNode } from "react";
import type { Mood, WorkStatus } from "@/engine/types";

export function PageHeader({ title, lede, children }: { title: string; lede?: string; children?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[26px] font-black leading-none tracking-tight text-ink">{title}</h1>
        {lede ? <p className="mt-1 max-w-2xl text-muted">{lede}</p> : null}
      </div>
      {children}
    </header>
  );
}

/** A story block: ruled off at the top rather than boxed. */
export function Card({ children, className = "", id }: { children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`rounded-[14px] border border-line bg-white p-4 ${className}`}>
      {children}
    </section>
  );
}

const PILL = { good: "bg-[#def3e8] text-[#145c38]", warn: "bg-[#fff1cc] text-[#6b4500]", bad: "bg-[#fde8ef] text-[#8f0f38]", teal: "bg-[#e3f5f2] text-[#084f4b]" } as const;

/** A small rounded tag. Tint carries the meaning, the words say it too. */
export function Pill({ tone = "teal", children, className = "" }: { tone?: keyof typeof PILL; children: ReactNode; className?: string }) {
  return <span className={`inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-[12.5px] font-semibold ${PILL[tone]} ${className}`}>{children}</span>;
}

/** A card with a heading row. The heading is plain bold, never a ruled label. */
export function Panel({ title, aside, children, className = "", id }: { title?: ReactNode; aside?: ReactNode; children: ReactNode; className?: string; id?: string }) {
  return (
    <section id={id} className={`rounded-[14px] border border-line bg-white p-5 ${className}`}>
      {title || aside ? (
        <div className="mb-2 flex items-center gap-2">
          {title ? <h2 className="text-base font-bold leading-tight text-ink">{title}</h2> : null}
          {aside ? <div className="ml-auto text-sm">{aside}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}

/** Small red label above a headline. */
export function Kicker({ children }: { children: ReactNode }) {
  return <p className="text-[13px] font-semibold text-accent">{children}</p>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 data-section-title className="mb-2 text-base font-bold leading-tight text-ink">{children}</h2>;
}

export function Explain({ tip, children }: { tip: string; children: ReactNode }) {
  return (
    <span className="cursor-help underline decoration-muted/50 decoration-dotted underline-offset-4" title={tip}>
      {children}
      <span className="sr-only"> ({tip})</span>
    </span>
  );
}

export function StatBar({ label, value, tip }: { label: string; value: number; tip: string }) {
  return (
    <div>
      <div className="mb-1 flex items-center justify-between text-sm">
        <span>{label}</span>
        <Explain tip={tip}>{value}</Explain>
      </div>
      <div className="h-2 overflow-hidden rounded-full bg-line" aria-hidden>
        <div className="h-full bg-brand" style={{ width: `${Math.max(2, Math.min(100, value))}%` }} />
      </div>
    </div>
  );
}

export function Progress({ value }: { value: number }) {
  return (
    <div className="h-1.5 overflow-hidden rounded-full bg-line" aria-hidden>
      <div className="h-full bg-pop" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

const STATUS_STYLE: Record<WorkStatus, string> = {
  AVAILABLE: "bg-[#fff1cc] text-[#6b4500]",
  IN_PREP: "bg-[#e3f5f2] text-[#084f4b]",
  SHOOTING: "bg-[#def3e8] text-[#145c38]",
  POST_PRODUCTION: "bg-[#e3f5f2] text-[#084f4b]",
  AIRING: "bg-[#e3f5f2] text-[#084f4b]",
};

export const STATUS_LABEL: Record<WorkStatus, string> = {
  AVAILABLE: "Available",
  IN_PREP: "In prep",
  SHOOTING: "Shooting",
  POST_PRODUCTION: "Post-production",
  AIRING: "Airing",
};

export function MediumMark({ medium, film, tv }: { medium?: string; film?: number; tv?: number }) {
  if (!medium) return null;
  return (
    <span className="inline-flex flex-wrap items-center gap-1 text-xs">
      <span className="rounded-full bg-brand px-2 py-0.5 font-semibold text-white">{medium}</span>
      {film != null ? <span className="text-muted">Film {film}</span> : null}
      {tv != null ? <span className="text-muted">TV {tv}</span> : null}
    </span>
  );
}

export function StatusBadge({ status }: { status: WorkStatus }) {
  return <span className={`inline-flex h-6 items-center whitespace-nowrap rounded-full px-2.5 text-[12.5px] font-semibold ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
}

const MOOD_STYLE: Record<Mood, string> = {
  Thrilled: "bg-good",
  Content: "bg-good/60",
  Uneasy: "bg-warn",
  Unhappy: "bg-accent-soft",
  Furious: "bg-accent-dark",
};

export function MoodDot({ mood }: { mood: Mood }) {
  return (
    <span className="inline-flex items-center gap-1.5 text-sm">
      <span className={`inline-block h-2.5 w-2.5 rounded-full ${MOOD_STYLE[mood]}`} aria-hidden />
      <span>{mood}</span>
    </span>
  );
}

export function Empty({ title, body, href, action }: { title: string; body: string; href?: string; action?: string }) {
  return (
    <div className="rounded-[14px] border border-line bg-white px-6 py-12 text-center">
      <h2 className="text-xl font-bold tracking-tight text-ink">{title}</h2>
      <p className="mx-auto mt-2 max-w-md text-muted">{body}</p>
      {href && action ? (
        <a href={href} className={`${buttonClass()} mt-5`}>
          {action}
        </a>
      ) : null}
    </div>
  );
}

export function FlashBanner({ notice, error, warn }: { notice?: string; error?: string; warn?: string }) {
  if (!notice && !error && !warn) return null;
  const tone = warn ? "border-warn bg-warn-wash" : error ? "border-accent bg-alert" : "border-brand bg-wash";
  return (
    <div className={`mb-5 rounded-[10px] border-l-4 px-4 py-3 text-sm ${tone}`} role="status">
      {warn || error || notice}
    </div>
  );
}

export function buttonClass(kind: "primary" | "secondary" | "danger" = "primary"): string {
  const base = "inline-flex min-h-9 [@media(pointer:coarse)]:min-h-11 items-center justify-center whitespace-nowrap rounded-[10px] border-[1.5px] px-3.5 py-2 text-[13.5px] font-semibold leading-none transition disabled:cursor-not-allowed disabled:opacity-50";
  if (kind === "secondary") return `${base} border-brand bg-white text-ink hover:bg-wash`;
  if (kind === "danger") return `${base} border-accent bg-white text-accent hover:bg-alert`;
  return `${base} border-brand bg-brand text-white hover:bg-brand-dark`;
}
