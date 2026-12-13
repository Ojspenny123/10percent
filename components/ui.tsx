import type { ReactNode } from "react";
import type { Mood, WorkStatus } from "@/engine/types";

export function PageHeader({ title, lede, children }: { title: string; lede?: string; children?: ReactNode }) {
  return (
    <header className="mb-5 flex flex-wrap items-end justify-between gap-4">
      <div>
        <h1 className="text-[28px] font-black leading-none tracking-tight">{title}</h1>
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

/** Small red label above a headline. */
export function Kicker({ children }: { children: ReactNode }) {
  return <p className="text-xs font-black uppercase tracking-widest text-accent">{children}</p>;
}

export function SectionTitle({ children }: { children: ReactNode }) {
  return <h2 className="border-b-2 border-brand pb-1 text-sm font-black uppercase tracking-widest">{children}</h2>;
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
      <div className="h-2 overflow-hidden bg-line" aria-hidden>
        <div className="h-full bg-brand" style={{ width: `${Math.max(2, Math.min(100, value))}%` }} />
      </div>
    </div>
  );
}

export function Progress({ value }: { value: number }) {
  return (
    <div className="h-1.5 overflow-hidden bg-line" aria-hidden>
      <div className="h-full bg-pop" style={{ width: `${Math.max(0, Math.min(100, value))}%` }} />
    </div>
  );
}

const STATUS_STYLE: Record<WorkStatus, string> = {
  AVAILABLE: "border-good text-good",
  IN_PREP: "border-warn text-warn",
  SHOOTING: "border-accent text-accent",
  POST_PRODUCTION: "border-muted text-muted",
  AIRING: "border-brand text-ink",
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
      <span className="bg-brand px-1.5 py-0.5 font-semibold text-white">{medium}</span>
      {film != null ? <span className="text-muted">Film {film}</span> : null}
      {tv != null ? <span className="text-muted">TV {tv}</span> : null}
    </span>
  );
}

export function StatusBadge({ status }: { status: WorkStatus }) {
  return <span className={`whitespace-nowrap border px-1.5 py-0.5 text-xs font-semibold ${STATUS_STYLE[status]}`}>{STATUS_LABEL[status]}</span>;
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
      <span className={`inline-block h-2.5 w-2.5 ${MOOD_STYLE[mood]}`} aria-hidden />
      <span>{mood}</span>
    </span>
  );
}

export function Empty({ title, body, href, action }: { title: string; body: string; href?: string; action?: string }) {
  return (
    <div className="border-y border-line px-6 py-12 text-center">
      <h2 className="text-2xl font-black tracking-tight">{title}</h2>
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
    <div className={`mb-5 border-l-4 px-4 py-3 text-sm ${tone}`} role="status">
      {warn || error || notice}
    </div>
  );
}

export function buttonClass(kind: "primary" | "secondary" | "danger" = "primary"): string {
  const base = "inline-flex min-h-10 items-center justify-center border px-4 py-2 text-sm font-semibold transition disabled:cursor-not-allowed disabled:opacity-50";
  if (kind === "secondary") return `${base} border-brand bg-white text-ink hover:bg-wash`;
  if (kind === "danger") return `${base} border-accent bg-white text-accent hover:bg-alert`;
  return `${base} border-brand bg-brand text-white hover:bg-brand-dark`;
}
