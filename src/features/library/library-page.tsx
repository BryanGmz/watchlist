"use client";

import { Loader2, Plus, Sparkles } from "lucide-react";
import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/button";
import { Segmented } from "@/components/ui/segmented";
import { ApiError } from "@/lib/api-client";
import { useProfile, useSession, useStats, useTitles, useUpdateTitle } from "@/lib/queries";
import { MEDIA_FORMATS, MEDIA_KINDS, SORT_OPTIONS, TITLE_STATUSES, type TitleStatus } from "@/shared/domain";
import { STATUS_LABELS } from "@/shared/labels";
import { AddTitleDialog } from "./add-title-dialog";
import { Header } from "./header";
import { TitleCard, TitleCardSkeleton } from "./title-card";
import { TitleSheet } from "./title-sheet";
import { Landing } from "./landing";
import { Toolbar, type LibraryFilters } from "./toolbar";

const DEFAULTS: LibraryFilters = {
  status: "pending",
  q: "",
  sort: "score",
  genres: [],
  favorite: false,
  needsReview: false,
};

function readUrl(): { filters: LibraryFilters; open: string | null } {
  const sp = new URLSearchParams(window.location.search);
  const pick = <T extends string>(v: string | null, allowed: readonly T[]) => (v && (allowed as readonly string[]).includes(v) ? (v as T) : undefined);
  return {
    filters: {
      status: pick(sp.get("status"), TITLE_STATUSES) ?? DEFAULTS.status,
      q: sp.get("q") ?? "",
      sort: pick(sp.get("sort"), SORT_OPTIONS) ?? DEFAULTS.sort,
      genres: sp.get("genres")?.split(",").filter(Boolean) ?? [],
      kind: pick(sp.get("kind"), MEDIA_KINDS),
      format: pick(sp.get("format"), MEDIA_FORMATS),
      favorite: sp.get("favorite") === "1",
      needsReview: sp.get("review") === "1",
    },
    open: sp.get("t"),
  };
}

function writeUrl(f: LibraryFilters, open: string | null) {
  const sp = new URLSearchParams();
  if (f.status !== DEFAULTS.status) sp.set("status", f.status);
  if (f.q) sp.set("q", f.q);
  if (f.sort !== DEFAULTS.sort) sp.set("sort", f.sort);
  if (f.genres.length) sp.set("genres", f.genres.join(","));
  if (f.kind) sp.set("kind", f.kind);
  if (f.format) sp.set("format", f.format);
  if (f.favorite) sp.set("favorite", "1");
  if (f.needsReview) sp.set("review", "1");
  if (open) sp.set("t", open);
  const qs = sp.toString();
  window.history.replaceState(null, "", qs ? `?${qs}` : window.location.pathname);
}

export function LibraryPage({ username }: { username?: string }) {
  const [filters, setFilters] = useState<LibraryFilters>(DEFAULTS);
  const [openId, setOpenId] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  useEffect(() => {
    // Restore state from the URL after hydration (the page is prerendered without it).
    const { filters: f, open } = readUrl();
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFilters(f);
    setOpenId(open);
    setReady(true);
  }, []);
  useEffect(() => {
    if (ready) writeUrl(filters, openId);
  }, [filters, openId, ready]);

  const { data: session, isLoading: sessionLoading } = useSession();
  const profileQuery = useProfile(username);
  const signedIn = Boolean(session?.profile);
  // Own list when there's no username, or when the username is mine.
  const canEdit = username ? Boolean(profileQuery.data?.isOwner) : signedIn;
  const listReady = username ? profileQuery.isSuccess : signedIn;
  const { data: stats } = useStats(username, listReady);
  const update = useUpdateTitle();

  const onChange = useCallback((patch: Partial<LibraryFilters>) => setFilters((f) => ({ ...f, ...patch })), []);

  const params = useMemo(
    () => ({
      user: username,
      status: filters.needsReview ? undefined : filters.status,
      q: filters.q || undefined,
      sort: filters.sort,
      genres: filters.genres,
      kind: filters.kind,
      format: filters.format,
      favorite: filters.favorite || undefined,
      needsReview: filters.needsReview || undefined,
    }),
    [filters, username],
  );
  const query = useTitles(params, listReady);
  const items = query.data?.pages.flatMap((p) => p.items) ?? [];
  const total = query.data?.pages[0]?.total ?? 0;

  // Infinite scroll sentinel
  const sentinel = useRef<HTMLDivElement>(null);
  const { hasNextPage, isFetchingNextPage, fetchNextPage } = query;
  useEffect(() => {
    const el = sentinel.current;
    if (!el) return;
    const io = new IntersectionObserver((entries) => {
      if (entries[0].isIntersecting && hasNextPage && !isFetchingNextPage) fetchNextPage();
    }, { rootMargin: "800px" });
    io.observe(el);
    return () => io.disconnect();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);

  const counts = stats?.byStatus;

  // On first load, if the chosen tab is empty (e.g. a profile with no pending), jump to one with titles.
  const autoTab = useRef(false);
  useEffect(() => {
    if (!ready || autoTab.current || !counts) return;
    autoTab.current = true;
    if (new URLSearchParams(window.location.search).has("status") || counts[filters.status] > 0) return;
    const first = (["pending", "watching", "watched", "dropped"] as const).find((s) => counts[s] > 0);
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (first) setFilters((f) => ({ ...f, status: first }));
  }, [ready, counts, filters.status]);
  const reviewCount = (stats?.byMatch.needs_review ?? 0) + (stats?.byMatch.not_found ?? 0);
  const unprocessed = stats?.byMatch.unprocessed ?? 0;
  const tabs = TITLE_STATUSES.filter((s) => s !== "dropped" || (counts?.dropped ?? 0) > 0);
  const owner = profileQuery.data?.profile;

  if (!username && !sessionLoading && session && !signedIn) return <Landing />;
  if (username && profileQuery.isError) {
    const notFound = profileQuery.error instanceof ApiError && profileQuery.error.status === 404;
    return (
      <>
        <Header />
        <main className="mx-auto max-w-xl px-6 py-24 text-center">
          <p className="text-lg font-semibold">{notFound ? "Este perfil no existe o es privado" : "No se pudo cargar el perfil"}</p>
          <Link href="/" className="text-accent text-sm mt-3 inline-block">Ir al inicio</Link>
        </main>
      </>
    );
  }

  return (
    <>
      <Header onAdd={canEdit ? () => setAddOpen(true) : undefined} />
      <main className="mx-auto max-w-[1600px] px-4 sm:px-6 pb-24">
        <section className="pt-8 pb-6 flex flex-col gap-5">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              {username && owner && !canEdit && (
                <p className="text-sm text-accent font-medium mb-1">
                  Lista de {owner.displayName || `@${owner.username}`}
                </p>
              )}
              <h1 className="text-3xl sm:text-4xl font-bold tracking-tight">
                {filters.needsReview ? "Por revisar" : STATUS_LABELS[filters.status]}
              </h1>
              <p className="text-ink-400 mt-1 text-sm">
                {query.isLoading ? "Cargando…" : `${total.toLocaleString("es")} ${total === 1 ? "título" : "títulos"}`}
                {stats?.total ? ` · ${stats.total.toLocaleString("es")} en total` : ""}
                {username && !canEdit && (
                  <>
                    {" · "}
                    <Link href={`/u/${username}/estadisticas`} className="text-accent hover:underline">
                      Ver estadísticas
                    </Link>
                  </>
                )}
              </p>
            </div>
            {!filters.needsReview && (
              <Segmented
                value={filters.status}
                onChange={(status: TitleStatus) => onChange({ status })}
                options={tabs.map((s) => ({ value: s, label: STATUS_LABELS[s], count: counts?.[s] }))}
                className="max-w-full overflow-x-auto"
              />
            )}
          </div>

          {canEdit && session?.legacyAvailable && (
            <Link
              href="/importar"
              className="flex items-center gap-3 rounded-2xl border border-accent/30 bg-accent-soft px-4 py-3 text-sm hover:border-accent/60 transition"
            >
              <Sparkles className="size-4 text-accent shrink-0" />
              <span>Tu biblioteca anterior está lista para pasar a esta cuenta. Tráela desde Importar →</span>
            </Link>
          )}

          {canEdit && unprocessed > 0 && (
            <Link
              href="/importar"
              className="flex items-center gap-3 rounded-2xl border border-accent/30 bg-accent-soft px-4 py-3 text-sm hover:border-accent/60 transition"
            >
              <Sparkles className="size-4 text-accent shrink-0" />
              <span>
                <b>{unprocessed}</b> títulos todavía no tienen portada ni datos. Completa la importación →
              </span>
            </Link>
          )}

          <Toolbar filters={filters} onChange={onChange} genres={stats?.genres ?? []} canEdit={canEdit} reviewCount={reviewCount} />
        </section>

        {!listReady || query.isLoading ? (
          <Grid>
            {Array.from({ length: 18 }, (_, i) => (
              <TitleCardSkeleton key={i} />
            ))}
          </Grid>
        ) : items.length === 0 ? (
          <EmptyState canEdit={canEdit} filtered={Boolean(filters.q || filters.genres.length || filters.kind || filters.format || filters.favorite)} onAdd={() => setAddOpen(true)} hasAny={(stats?.total ?? 0) > 0} />
        ) : (
          <Grid>
            {items.map((item, i) => (
              <TitleCard
                key={item.id}
                item={item}
                index={i}
                canEdit={canEdit}
                onOpen={setOpenId}
                onQuickWatched={(id) => update.mutate({ id, patch: { status: "watched" } })}
              />
            ))}
          </Grid>
        )}
        <div ref={sentinel} className="h-10" />
        {isFetchingNextPage && (
          <div className="grid place-items-center py-6 text-ink-400">
            <Loader2 className="size-5 animate-spin" />
          </div>
        )}
      </main>

      <TitleSheet id={openId} canEdit={canEdit} onClose={() => setOpenId(null)} onOpen={setOpenId} />
      {canEdit && (
        <AddTitleDialog open={addOpen} onOpenChange={setAddOpen} defaultStatus={filters.status} onOpenTitle={(id) => setOpenId(id)} />
      )}
    </>
  );
}

function Grid({ children }: { children: React.ReactNode }) {
  return (
    <div className="grid gap-x-4 gap-y-7 grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 xl:grid-cols-6 2xl:grid-cols-7">
      {children}
    </div>
  );
}

function EmptyState({ canEdit, filtered, onAdd, hasAny }: { canEdit: boolean; filtered: boolean; onAdd: () => void; hasAny: boolean }) {
  return (
    <div className="rounded-3xl border border-dashed border-ink-700 py-20 px-6 text-center">
      <p className="text-lg font-semibold">{filtered ? "Nada coincide con esos filtros" : "Aquí no hay nada todavía"}</p>
      <p className="text-ink-400 text-sm mt-1">
        {filtered
          ? "Prueba quitando algún filtro o buscando otro nombre."
          : !hasAny && canEdit
            ? "Pega tu lista en Importar (un título por línea) o agrega títulos uno por uno."
            : canEdit
              ? "Cuando agregues títulos aparecerán aquí."
              : "Todavía no hay títulos en esta sección."}
      </p>
      {canEdit && !filtered && (
        <div className="mt-5 flex justify-center gap-2">
          {!hasAny && (
            <Link href="/importar">
              <Button variant="secondary">Importar una lista</Button>
            </Link>
          )}
          <Button variant="primary" onClick={onAdd}>
            <Plus className="size-4" /> Agregar título
          </Button>
        </div>
      )}
    </div>
  );
}
