import { GiveUp } from "@/components/press";

/** Holds the page's shape under the masthead while the next section loads. */
export default function OfficeLoading() {
  return (
    <main aria-busy="true">
      <p className="sr-only" role="status">Loading</p>
      <GiveUp />
      <div className="skeleton h-9 w-56" />
      <div className="skeleton mt-3 h-4 w-full max-w-lg" />
      <div className="mt-6 grid gap-4 sm:grid-cols-3">
        {[0, 1, 2, 3, 4, 5].map((item) => (
          <div key={item} className="border-t-2 border-line pt-3">
            <div className="skeleton h-5 w-2/3" />
            <div className="skeleton mt-2 h-4 w-full" />
            <div className="skeleton mt-2 h-4 w-4/5" />
          </div>
        ))}
      </div>
    </main>
  );
}
