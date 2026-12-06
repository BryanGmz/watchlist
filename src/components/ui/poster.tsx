"use client";

import { useState } from "react";
import { cn } from "./cn";

function hashColor(s: string) {
  let h = 0;
  for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) | 0;
  return `hsl(${Math.abs(h) % 360} 45% 32%)`;
}

/** Cover image with a typographic fallback when there is none (or it fails). */
export function Poster({
  src,
  title,
  color,
  className,
  showTitle = false,
}: {
  src: string | null;
  title: string;
  color?: string | null;
  className?: string;
  /** Print the title on the fallback (when no cover is available). */
  showTitle?: boolean;
}) {
  const [failed, setFailed] = useState(false);
  const bg = color ?? hashColor(title);
  return (
    <div className={cn("relative overflow-hidden bg-ink-800", className)} style={{ backgroundColor: bg }}>
      {src && !failed ? (
        // Covers come from AniList/TMDB CDNs; plain <img> avoids image-optimization quotas.
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={src}
          alt={title}
          loading="lazy"
          decoding="async"
          onError={() => setFailed(true)}
          className="absolute inset-0 h-full w-full object-cover"
        />
      ) : (
        <div
          className="absolute inset-0 flex items-end p-3"
          style={{ background: `linear-gradient(160deg, ${bg}, #07070c 95%)` }}
        >
          {showTitle && <span className="font-semibold leading-tight text-white/85 line-clamp-4 text-sm">{title}</span>}
        </div>
      )}
    </div>
  );
}
