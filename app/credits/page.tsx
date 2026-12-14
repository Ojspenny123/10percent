import type { Metadata } from "next";

export const metadata: Metadata = { title: "Credits" };

export default function CreditsPage() {
  return (
    <main className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="text-2xl font-bold">Credits and where things come from</h1>
      <section className="mt-6 space-y-3">
        <h2 className="text-lg font-semibold">Real data</h2>
        <a href="https://www.themoviedb.org/" target="_blank" rel="noreferrer" className="inline-block">
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src="/tmdb.svg" alt="TMDB" className="h-8 w-auto" />
        </a>
        <p>This product uses the TMDB API but is not endorsed or certified by TMDB.</p>
        <p className="text-sm text-muted">From TMDB: actor and director names, portraits, birth years, public filmographies and their listed budgets and box office. We copy these in as they are and do not claim them as our own.</p>
      </section>
      <section className="mt-6 space-y-3">
        <h2 className="text-lg font-semibold">Made up for the game</h2>
        <p>Everything about how people behave is fictional. That covers their preferences, loyalty, moods, ambitions, contract terms, the events that happen to them, and how each film performs after you get involved.</p>
        <p className="text-sm text-muted">These are game rules and dice rolls. They are not facts about any real person and not predictions about the real film business. Real people do not say or do the things the game shows them saying or doing.</p>
      </section>
      <section className="mt-6 space-y-3">
        <h2 className="text-lg font-semibold">Your saves</h2>
        <p className="text-sm text-muted">Your career is stored in this browser on this device. It is not sent anywhere.</p>
      </section>
      <p className="mt-8 text-sm text-muted">Built by OJ Spenny Gaming.</p>
    </main>
  );
}
