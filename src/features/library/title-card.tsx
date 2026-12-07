"use client";

import { AlertTriangle, Check, Heart, Play } from "lucide-react";
import { motion } from "motion/react";
import { Poster } from "@/components/ui/poster";
import { ScoreBadge } from "@/components/ui/score-badge";
import type { TitleCard as Card } from "@/shared/domain";
import { FORMAT_LABELS } from "@/shared/labels";

interface Props {
  item: Card;
  index: number;
  canEdit: boolean;
  onOpen: (id: string) => void;
  onQuickWatched?: (id: string) => void;
}

export function TitleCard({ item, index, canEdit, onOpen, onQuickWatched }: Props) {
  const review = item.matchStatus === "needs_review" || item.matchStatus === "not_found" || item.matchStatus === "unprocessed";
  const meta = [item.year, item.episodes && item.format !== "MOVIE" ? `${item.episodes} eps` : null, ...item.genres.slice(0, 2)]
    .filter(Boolean)
    .join(" · ");

  return (
    <motion.article
      layout="position"
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.28, delay: Math.min(index % 48, 16) * 0.02 }}
      className="group relative"
    >
      <div className="relative aspect-[2/3] rounded-2xl overflow-hidden ring-1 ring-ink-700/60 shadow-lg shadow-black/40 transition duration-300 group-hover:-translate-y-1 group-hover:ring-accent/50">
        <Poster
          src={item.coverUrl}
          title={item.titleDisplay}
          color={item.coverColor}
          className="absolute inset-0 transition duration-500 group-hover:scale-[1.04]"
        />
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-ink-950 via-ink-950/5 to-transparent" />

        <button
          onClick={() => onOpen(item.id)}
          className="absolute inset-0 z-10 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-inset rounded-2xl"
          aria-label={`Ver ${item.titleDisplay}`}
        />

        <div className="pointer-events-none absolute top-2 left-2 right-2 z-20 flex items-start justify-between gap-1">
          <ScoreBadge score={item.score} source={item.scoreSource} />
          <div className="flex flex-col items-end gap-1">
            {item.format && (
              <span className="rounded-md bg-ink-950/75 backdrop-blur px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-ink-200">
                {FORMAT_LABELS[item.format]}
              </span>
            )}
            {item.favorite && <Heart className="size-4 fill-accent text-accent drop-shadow" />}
            {canEdit && review && (
              <span title="Revisar coincidencia" className="rounded-md bg-mid/90 p-1 text-ink-950">
                <AlertTriangle className="size-3" />
              </span>
            )}
          </div>
        </div>

        <div className="pointer-events-none absolute inset-x-0 bottom-0 z-20 p-3 pr-12">
          {item.status === "watching" && item.progress ? (
            <span className="mb-1.5 inline-flex items-center gap-1 rounded-md bg-accent px-1.5 py-0.5 text-[10px] font-bold text-ink-950">
              <Play className="size-2.5 fill-current" /> EP {item.progress}
              {item.episodes ? ` / ${item.episodes}` : ""}
            </span>
          ) : null}
          {meta && (
            <p className="text-[11px] leading-snug text-ink-200/90 line-clamp-2 translate-y-1 opacity-0 transition duration-300 group-hover:translate-y-0 group-hover:opacity-100">
              {meta}
            </p>
          )}
        </div>

        {canEdit && onQuickWatched && item.status !== "watched" && (
          <button
            onClick={() => onQuickWatched(item.id)}
            title="Marcar como vista"
            aria-label={`Marcar ${item.titleDisplay} como vista`}
            className="absolute bottom-2 right-2 z-30 grid place-items-center size-8 rounded-full bg-ink-950/80 backdrop-blur border border-ink-600 text-ink-100 transition sm:opacity-0 sm:group-hover:opacity-100 focus-visible:opacity-100 hover:bg-good hover:text-ink-950 hover:border-good cursor-pointer"
          >
            <Check className="size-4" />
          </button>
        )}
      </div>

      <button onClick={() => onOpen(item.id)} className="mt-2.5 px-0.5 block w-full text-left cursor-pointer" tabIndex={-1}>
        <h3 className="text-sm font-semibold leading-snug line-clamp-2 text-ink-100 group-hover:text-white">{item.titleDisplay}</h3>
        {item.titleSecondary && <p className="text-xs text-ink-400 line-clamp-1 mt-0.5">{item.titleSecondary}</p>}
        {item.personalRating ? (
          <p className="text-[11px] text-accent mt-1 font-mono tabular-nums">Mi nota: {item.personalRating}/10</p>
        ) : null}
      </button>
    </motion.article>
  );
}

export function TitleCardSkeleton() {
  return (
    <div>
      <div className="aspect-[2/3] rounded-2xl skeleton" />
      <div className="mt-2.5 h-3.5 w-4/5 rounded skeleton" />
      <div className="mt-1.5 h-3 w-1/2 rounded skeleton" />
    </div>
  );
}
