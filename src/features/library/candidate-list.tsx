"use client";

import { Check } from "lucide-react";
import { cn } from "@/components/ui/cn";
import { Poster } from "@/components/ui/poster";
import { ScoreBadge } from "@/components/ui/score-badge";
import type { MatchCandidate } from "@/shared/domain";
import { FORMAT_LABELS, KIND_LABELS } from "@/shared/labels";

export function CandidateList({
  items,
  onPick,
  pickingId,
  actionLabel = "Elegir",
  showConfidence,
}: {
  items: MatchCandidate[];
  onPick: (c: MatchCandidate) => void;
  pickingId?: string | null;
  actionLabel?: string;
  showConfidence?: boolean;
}) {
  return (
    <ul className="flex flex-col gap-2">
      {items.map((c) => {
        const key = `${c.source}:${c.externalId}`;
        return (
          <li key={key}>
            <button
              onClick={() => onPick(c)}
              disabled={Boolean(pickingId)}
              className={cn(
                "w-full flex gap-3 items-center rounded-xl border border-ink-700/70 bg-ink-850/70 p-2 pr-3 text-left transition hover:border-accent/60 hover:bg-ink-800 cursor-pointer disabled:opacity-60",
                pickingId === key && "border-accent",
              )}
            >
              <Poster src={c.coverUrl} title={c.title} className="w-12 aspect-[2/3] rounded-lg shrink-0" />
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium leading-snug line-clamp-2">{c.title}</p>
                {c.subtitle && <p className="text-xs text-ink-400 line-clamp-1">{c.subtitle}</p>}
                <p className="text-[11px] text-ink-400 mt-1 flex flex-wrap items-center gap-x-2">
                  <span>{c.source === "anilist" ? "AniList" : "TMDB"}</span>
                  {c.kind !== "unknown" && <span>{KIND_LABELS[c.kind]}</span>}
                  {c.format && <span>{FORMAT_LABELS[c.format]}</span>}
                  {c.year && <span>{c.year}</span>}
                  {showConfidence && <span className="text-ink-500">coincide {Math.round(c.confidence * 100)}%</span>}
                </p>
              </div>
              <div className="flex flex-col items-end gap-1.5 shrink-0">
                <ScoreBadge score={c.score} />
                <span className="inline-flex items-center gap-1 text-xs text-accent font-medium">
                  <Check className="size-3.5" />
                  {pickingId === key ? "…" : actionLabel}
                </span>
              </div>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
