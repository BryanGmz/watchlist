"use client";

import { ArrowDownWideNarrow, Heart, Search, SlidersHorizontal, TriangleAlert, X } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Input } from "@/components/ui/input";
import { Popover } from "@/components/ui/popover";
import type { MediaFormat, MediaKind, SortOption, TitleStatus } from "@/shared/domain";
import { FORMAT_LABELS, KIND_LABELS, SORT_LABELS } from "@/shared/labels";

export interface LibraryFilters {
  status: TitleStatus;
  q: string;
  sort: SortOption;
  genres: string[];
  kind?: MediaKind;
  format?: MediaFormat;
  favorite: boolean;
  needsReview: boolean;
}

const FORMATS: MediaFormat[] = ["TV", "MOVIE", "OVA", "ONA", "SPECIAL"];
const KINDS: MediaKind[] = ["anime", "movie", "series"];

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button
      onClick={onClick}
      className={cn(
        "rounded-full border px-3 py-1 text-xs transition-colors cursor-pointer",
        active ? "border-accent bg-accent-soft text-accent" : "border-ink-600 text-ink-300 hover:border-ink-400 hover:text-ink-100",
      )}
    >
      {children}
    </button>
  );
}

export function Toolbar({
  filters,
  onChange,
  genres,
  canEdit,
  reviewCount,
}: {
  filters: LibraryFilters;
  onChange: (patch: Partial<LibraryFilters>) => void;
  genres: { genre: string; count: number }[];
  canEdit: boolean;
  reviewCount: number;
}) {
  const [q, setQ] = useState(filters.q);
  const [prevQ, setPrevQ] = useState(filters.q);
  if (filters.q !== prevQ) {
    // External change (e.g. URL restore): sync the input during render.
    setPrevQ(filters.q);
    setQ(filters.q);
  }
  useEffect(() => {
    const t = setTimeout(() => {
      if (q !== filters.q) onChange({ q });
    }, 300);
    return () => clearTimeout(t);
  }, [q, filters.q, onChange]);

  const activeCount = filters.genres.length + (filters.kind ? 1 : 0) + (filters.format ? 1 : 0);
  const toggleGenre = (g: string) =>
    onChange({ genres: filters.genres.includes(g) ? filters.genres.filter((x) => x !== g) : [...filters.genres, g] });

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="size-4 absolute left-3 top-3 text-ink-400" />
          <Input
            value={q}
            onChange={(e) => setQ(e.target.value)}
            placeholder="Buscar por título (romaji, inglés o español)…"
            className="pl-9 pr-9"
            aria-label="Buscar"
          />
          {q && (
            <button onClick={() => setQ("")} className="absolute right-2.5 top-2.5 text-ink-400 hover:text-ink-100 cursor-pointer" aria-label="Limpiar búsqueda">
              <X className="size-4" />
            </button>
          )}
        </div>

        <label className="relative">
          <span className="sr-only">Ordenar</span>
          <ArrowDownWideNarrow className="size-4 absolute left-3 top-3 text-ink-400 pointer-events-none" />
          <select
            value={filters.sort}
            onChange={(e) => onChange({ sort: e.target.value as SortOption })}
            className="h-10 appearance-none rounded-xl bg-ink-850 border border-ink-600/70 pl-9 pr-8 text-sm text-ink-100 outline-none focus:border-accent/60 cursor-pointer"
          >
            {(Object.keys(SORT_LABELS) as SortOption[]).map((s) => (
              <option key={s} value={s}>
                {SORT_LABELS[s]}
              </option>
            ))}
          </select>
        </label>

        <Popover
          align="end"
          className="w-[min(92vw,420px)] max-h-[70dvh] overflow-y-auto"
          trigger={
            <Button variant="secondary">
              <SlidersHorizontal className="size-4" />
              Filtros
              {activeCount > 0 && <span className="rounded-md bg-accent text-ink-950 px-1.5 text-xs font-bold">{activeCount}</span>}
            </Button>
          }
        >
          <div className="flex flex-col gap-4">
            <section>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-400 mb-2">Tipo</h4>
              <div className="flex flex-wrap gap-1.5">
                <Chip active={!filters.kind} onClick={() => onChange({ kind: undefined })}>Todos</Chip>
                {KINDS.map((k) => (
                  <Chip key={k} active={filters.kind === k} onClick={() => onChange({ kind: filters.kind === k ? undefined : k })}>
                    {KIND_LABELS[k]}
                  </Chip>
                ))}
              </div>
            </section>
            <section>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-400 mb-2">Formato</h4>
              <div className="flex flex-wrap gap-1.5">
                <Chip active={!filters.format} onClick={() => onChange({ format: undefined })}>Todos</Chip>
                {FORMATS.map((f) => (
                  <Chip key={f} active={filters.format === f} onClick={() => onChange({ format: filters.format === f ? undefined : f })}>
                    {FORMAT_LABELS[f]}
                  </Chip>
                ))}
              </div>
            </section>
            <section>
              <h4 className="text-xs font-semibold uppercase tracking-wider text-ink-400 mb-2">Géneros</h4>
              {genres.length === 0 ? (
                <p className="text-xs text-ink-400">Aparecen cuando se completen los datos de tus títulos.</p>
              ) : (
                <div className="flex flex-wrap gap-1.5">
                  {genres.map((g) => (
                    <Chip key={g.genre} active={filters.genres.includes(g.genre)} onClick={() => toggleGenre(g.genre)}>
                      {g.genre} <span className="opacity-60 tabular-nums">{g.count}</span>
                    </Chip>
                  ))}
                </div>
              )}
            </section>
            {activeCount > 0 && (
              <Button variant="ghost" size="sm" className="self-start" onClick={() => onChange({ genres: [], kind: undefined, format: undefined })}>
                Limpiar filtros
              </Button>
            )}
          </div>
        </Popover>

        <Button
          variant={filters.favorite ? "primary" : "secondary"}
          size="icon"
          title="Solo favoritas"
          aria-pressed={filters.favorite}
          onClick={() => onChange({ favorite: !filters.favorite })}
        >
          <Heart className={cn("size-4", filters.favorite && "fill-current")} />
        </Button>

        {canEdit && reviewCount > 0 && (
          <Button
            variant={filters.needsReview ? "primary" : "secondary"}
            onClick={() => onChange({ needsReview: !filters.needsReview })}
            title="Títulos cuya coincidencia conviene revisar"
          >
            <TriangleAlert className="size-4" />
            Por revisar
            <span className="tabular-nums text-xs opacity-80">{reviewCount}</span>
          </Button>
        )}
      </div>

      {(filters.genres.length > 0 || filters.kind || filters.format) && (
        <div className="flex flex-wrap gap-1.5">
          {filters.kind && (
            <Chip active onClick={() => onChange({ kind: undefined })}>
              {KIND_LABELS[filters.kind]} <X className="inline size-3" />
            </Chip>
          )}
          {filters.format && (
            <Chip active onClick={() => onChange({ format: undefined })}>
              {FORMAT_LABELS[filters.format]} <X className="inline size-3" />
            </Chip>
          )}
          {filters.genres.map((g) => (
            <Chip key={g} active onClick={() => toggleGenre(g)}>
              {g} <X className="inline size-3" />
            </Chip>
          ))}
        </div>
      )}
    </div>
  );
}
