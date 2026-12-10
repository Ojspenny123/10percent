"use client";

import { useEffect, useRef, useState } from "react";
import { initials, tmdbImage } from "@/lib/images";

export function Portrait({
  path,
  name,
  className = "",
}: {
  path: string | null;
  name: string;
  className?: string;
}) {
  const [failed, setFailed] = useState(false);
  const image = useRef<HTMLImageElement>(null);
  // An image can fail before React attaches onError, so check once on mount.
  useEffect(() => {
    if (image.current?.complete && image.current.naturalWidth === 0) setFailed(true);
  }, []);
  const src = failed ? null : tmdbImage(path, "w342");
  if (!src) {
    return (
      <div className={`grid h-full w-full place-items-center bg-wash text-2xl font-black text-muted ${className}`} aria-hidden>
        {initials(name)}
      </div>
    );
  }
  return (
    // TMDB portraits are remote and need an onError fallback to initials.
    // eslint-disable-next-line @next/next/no-img-element
    <img ref={image} src={src} alt="" className={`h-full w-full object-cover ${className}`} onError={() => setFailed(true)} />
  );
}
