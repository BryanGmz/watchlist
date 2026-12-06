"use client";

import { Star } from "lucide-react";
import { useState } from "react";
import { cn } from "./cn";

/** 1–10 rating as 5 stars with half steps. */
export function RatingInput({
  value,
  onChange,
  disabled,
}: {
  value: number | null;
  onChange: (v: number | null) => void;
  disabled?: boolean;
}) {
  const [hover, setHover] = useState<number | null>(null);
  const shown = hover ?? value ?? 0;
  return (
    <div className="flex items-center gap-3">
      <div className="flex" onMouseLeave={() => setHover(null)}>
        {[1, 2, 3, 4, 5].map((star) => {
          const full = shown >= star * 2;
          const half = !full && shown >= star * 2 - 1;
          return (
            <div key={star} className="relative size-7">
              <Star className="absolute inset-0 size-7 text-ink-600" />
              <div className={cn("absolute inset-0 overflow-hidden", half ? "w-1/2" : full ? "w-full" : "w-0")}>
                <Star className="size-7 fill-accent text-accent" />
              </div>
              {!disabled && (
                <>
                  <button
                    type="button"
                    aria-label={`${star * 2 - 1} de 10`}
                    className="absolute inset-y-0 left-0 w-1/2 cursor-pointer"
                    onMouseEnter={() => setHover(star * 2 - 1)}
                    onClick={() => onChange(value === star * 2 - 1 ? null : star * 2 - 1)}
                  />
                  <button
                    type="button"
                    aria-label={`${star * 2} de 10`}
                    className="absolute inset-y-0 right-0 w-1/2 cursor-pointer"
                    onMouseEnter={() => setHover(star * 2)}
                    onClick={() => onChange(value === star * 2 ? null : star * 2)}
                  />
                </>
              )}
            </div>
          );
        })}
      </div>
      <span className="text-sm tabular-nums text-ink-300 font-mono w-12">{shown ? `${shown}/10` : "—"}</span>
    </div>
  );
}
