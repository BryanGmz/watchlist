"use client";

import { ExternalLink, Heart, Link2, Minus, Plus, Trash2, Wand2 } from "lucide-react";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Dialog } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/input";
import { Poster } from "@/components/ui/poster";
import { RatingInput } from "@/components/ui/rating-input";
import { ScoreBadge } from "@/components/ui/score-badge";
import { Segmented } from "@/components/ui/segmented";
import { useDeleteTitle, useTitleDetail, useUpdateTitle } from "@/lib/queries";
import type { Title, TitleStatus } from "@/shared/domain";
import { FORMAT_LABELS, KIND_LABELS, STATUS_SINGULAR } from "@/shared/labels";
import { MatchDialog } from "./match-dialog";

const STATUS_OPTIONS: TitleStatus[] = ["pending", "watching", "watched", "dropped"];

const MATCH_LABEL: Record<Title["matchStatus"], string> = {
  matched: "Identificado automáticamente",
  manual: "Elegido manualmente",
  needs_review: "Coincidencia dudosa — revísala",
  not_found: "No se encontró en los catálogos",
  unprocessed: "Pendiente de completar datos",
};

export function TitleSheet({
  id,
  isAdmin,
  onClose,
  onOpen,
}: {
  id: string | null;
  isAdmin: boolean;
  onClose: () => void;
  onOpen: (id: string) => void;
}) {
  const { data, isLoading } = useTitleDetail(id);
  const update = useUpdateTitle();
  const del = useDeleteTitle();
  const [matchOpen, setMatchOpen] = useState(false);
  const t = data?.title;

  const patch = (p: Parameters<typeof update.mutate>[0]["patch"]) => t && update.mutate({ id: t.id, patch: p });

  return (
    <Dialog open={Boolean(id)} onOpenChange={(o) => !o && onClose()} title={t?.titleDisplay ?? "Detalle"} variant="sheet" hideHeader>
      <div className="flex-1 overflow-y-auto">
        {isLoading || !t ? (
          <div className="p-6 space-y-4">
            <div className="h-48 rounded-2xl skeleton" />
            <div className="h-6 w-2/3 rounded skeleton" />
            <div className="h-4 w-1/3 rounded skeleton" />
          </div>
        ) : (
          <>
            {/* Hero */}
            <div className="relative h-56 sm:h-64">
              {t.bannerUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={t.bannerUrl} alt="" className="absolute inset-0 h-full w-full object-cover" />
              ) : (
                <div
                  className="absolute inset-0"
                  style={{ background: `radial-gradient(120% 120% at 20% 0%, ${t.coverColor ?? "#ff8a5b"}55, #07070c 70%)` }}
                />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-ink-900 via-ink-900/60 to-ink-900/10" />
            </div>

            <div className="relative -mt-36 px-5 sm:px-7 pb-8">
              <div className="flex gap-5 items-end">
                <Poster
                  src={t.coverUrl}
                  title={t.titleDisplay}
                  color={t.coverColor}
                  className="w-28 sm:w-36 aspect-[2/3] shrink-0 rounded-2xl ring-1 ring-ink-600 shadow-2xl"
                  showTitle
                />
                <div className="min-w-0 pb-1">
                  <div className="flex flex-wrap items-center gap-1.5 mb-2">
                    <ScoreBadge score={t.score} source={t.scoreSource} className="text-sm" />
                    {t.format && <span className="rounded-md bg-ink-800 px-2 py-0.5 text-xs text-ink-200">{FORMAT_LABELS[t.format]}</span>}
                    {t.kind !== "unknown" && <span className="rounded-md bg-ink-800 px-2 py-0.5 text-xs text-ink-200">{KIND_LABELS[t.kind]}</span>}
                  </div>
                  <h2 className="text-xl sm:text-2xl font-bold leading-tight tracking-tight">{t.titleDisplay}</h2>
                  {t.titleSecondary && <p className="text-sm text-ink-400 mt-1">{t.titleSecondary}</p>}
                </div>
              </div>

              <dl className="mt-5 grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
                {[
                  ["Año", t.year],
                  ["Episodios", t.format === "MOVIE" ? null : t.episodes],
                  ["Duración", t.duration ? `${t.duration} min` : null],
                  ["Estudio", t.studios[0]],
                ]
                  .filter(([, v]) => v)
                  .map(([k, v]) => (
                    <div key={k as string} className="rounded-xl bg-ink-850 border border-ink-700/70 px-3 py-2">
                      <dt className="text-[11px] uppercase tracking-wider text-ink-400">{k}</dt>
                      <dd className="font-medium truncate">{v}</dd>
                    </div>
                  ))}
              </dl>

              {t.genres.length > 0 && (
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {t.genres.map((g) => (
                    <span key={g} className="rounded-full border border-ink-600 px-2.5 py-0.5 text-xs text-ink-200">
                      {g}
                    </span>
                  ))}
                </div>
              )}

              {/* User controls */}
              <section className="mt-6 space-y-4 rounded-2xl border border-ink-700/70 bg-ink-850/60 p-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  {isAdmin ? (
                    <Segmented
                      size="sm"
                      value={t.status}
                      onChange={(status) => patch({ status })}
                      options={STATUS_OPTIONS.map((s) => ({ value: s, label: STATUS_SINGULAR[s] }))}
                    />
                  ) : (
                    <span className="rounded-lg bg-ink-800 px-3 py-1.5 text-sm">{STATUS_SINGULAR[t.status]}</span>
                  )}
                  <Button
                    variant={t.favorite ? "primary" : "secondary"}
                    size="sm"
                    disabled={!isAdmin}
                    onClick={() => patch({ favorite: !t.favorite })}
                  >
                    <Heart className={cn("size-3.5", t.favorite && "fill-current")} />
                    {t.favorite ? "Favorita" : "Marcar favorita"}
                  </Button>
                </div>

                {t.status === "watching" && (
                  <div className="flex items-center gap-3">
                    <span className="text-sm text-ink-300">Voy en el episodio</span>
                    <div className="flex items-center gap-1">
                      <Button size="icon" variant="ghost" disabled={!isAdmin || !t.progress} onClick={() => patch({ progress: Math.max(0, (t.progress ?? 0) - 1) })} aria-label="Restar episodio">
                        <Minus className="size-4" />
                      </Button>
                      <span className="w-14 text-center font-mono tabular-nums">
                        {t.progress ?? 0}
                        {t.episodes ? <span className="text-ink-400">/{t.episodes}</span> : null}
                      </span>
                      <Button size="icon" variant="ghost" disabled={!isAdmin} onClick={() => patch({ progress: (t.progress ?? 0) + 1 })} aria-label="Sumar episodio">
                        <Plus className="size-4" />
                      </Button>
                    </div>
                  </div>
                )}

                <div>
                  <p className="text-xs uppercase tracking-wider text-ink-400 mb-1.5">Mi calificación</p>
                  <RatingInput value={t.personalRating} disabled={!isAdmin} onChange={(v) => patch({ personalRating: v })} />
                </div>

                <div>
                  <p className="text-xs uppercase tracking-wider text-ink-400 mb-1.5">Notas</p>
                  {isAdmin ? (
                    <NotesField key={`${t.id}:${t.notes ?? ""}`} initial={t.notes ?? ""} onSave={(notes) => patch({ notes })} />
                  ) : (
                    <p className="text-sm text-ink-200 whitespace-pre-wrap">{t.notes || "—"}</p>
                  )}
                </div>
              </section>

              {t.synopsis && (
                <section className="mt-6">
                  <h3 className="text-sm font-semibold mb-2">Sinopsis</h3>
                  <p className="text-sm leading-relaxed text-ink-200 whitespace-pre-line">{t.synopsis}</p>
                  {t.source === "anilist" && <p className="text-[11px] text-ink-500 mt-2">Sinopsis de AniList (en inglés).</p>}
                </section>
              )}

              {data.franchise.length > 1 && (
                <section className="mt-6">
                  <h3 className="text-sm font-semibold mb-3">
                    De la misma franquicia <span className="text-ink-400 font-normal">· {data.franchise.length}</span>
                  </h3>
                  <div className="flex gap-3 overflow-x-auto pb-2 -mx-1 px-1">
                    {data.franchise.map((f) => (
                      <button
                        key={f.id}
                        onClick={() => onOpen(f.id)}
                        className={cn(
                          "w-24 shrink-0 text-left cursor-pointer group",
                          f.id === t.id && "opacity-50 pointer-events-none",
                        )}
                      >
                        <Poster src={f.coverUrl} title={f.titleDisplay} color={f.coverColor} className="aspect-[2/3] rounded-xl ring-1 ring-ink-700 group-hover:ring-accent" />
                        <p className="text-[11px] mt-1.5 line-clamp-2 leading-snug">{f.titleDisplay}</p>
                        <p className={cn("text-[10px]", f.status === "watched" ? "text-good" : f.status === "watching" ? "text-accent" : "text-ink-400")}>
                          {STATUS_SINGULAR[f.status]} {f.year ? `· ${f.year}` : ""}
                        </p>
                      </button>
                    ))}
                  </div>
                </section>
              )}

              <section className="mt-6 rounded-2xl border border-ink-700/70 p-4 text-sm space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className={cn("text-xs", t.matchStatus === "needs_review" || t.matchStatus === "not_found" ? "text-mid" : "text-ink-400")}>
                    {MATCH_LABEL[t.matchStatus]}
                    {t.matchConfidence !== null && t.matchStatus !== "manual" ? ` · ${Math.round(t.matchConfidence * 100)}%` : ""}
                  </span>
                  {t.siteUrl && (
                    <a href={t.siteUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-1 text-xs text-ink-300 hover:text-accent">
                      Ver en {t.source === "tmdb" ? "TMDB" : "AniList"} <ExternalLink className="size-3" />
                    </a>
                  )}
                </div>
                {t.rawInput && t.rawInput !== t.titleDisplay && (
                  <p className="text-xs text-ink-400">
                    <Link2 className="inline size-3 mr-1" />
                    Tu línea original: <span className="text-ink-300">{t.rawInput}</span>
                  </p>
                )}
                {isAdmin && (
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button size="sm" variant={t.matchStatus === "needs_review" || t.matchStatus === "not_found" ? "primary" : "secondary"} onClick={() => setMatchOpen(true)}>
                      <Wand2 className="size-3.5" />
                      {t.matchStatus === "needs_review" || t.matchStatus === "not_found" ? "Elegir el título correcto" : "Corregir coincidencia"}
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      onClick={() => {
                        if (confirm(`¿Eliminar «${t.titleDisplay}» de tu lista?`)) del.mutate(t.id, { onSuccess: onClose });
                      }}
                    >
                      <Trash2 className="size-3.5" /> Eliminar
                    </Button>
                  </div>
                )}
              </section>
            </div>
          </>
        )}
      </div>
      {t && isAdmin && (
        <MatchDialog
          open={matchOpen}
          onOpenChange={setMatchOpen}
          title={t}
          onResolved={(newId) => {
            setMatchOpen(false);
            if (newId !== t.id) onOpen(newId);
          }}
        />
      )}
    </Dialog>
  );
}

function NotesField({ initial, onSave }: { initial: string; onSave: (v: string | null) => void }) {
  const [value, setValue] = useState(initial);
  return (
    <Textarea
      value={value}
      placeholder="Orden de visionado, dónde verla, qué te pareció…"
      onChange={(e) => setValue(e.target.value)}
      onBlur={() => value !== initial && onSave(value.trim() || null)}
    />
  );
}
