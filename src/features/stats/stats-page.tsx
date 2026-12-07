"use client";

import { useState } from "react";
import { Header } from "@/features/library/header";
import Link from "next/link";
import { useProfile, useSession, useStats } from "@/lib/queries";
import { KIND_LABELS } from "@/shared/labels";

export function StatsPage({ username }: { username?: string }) {
  const { data: session } = useSession();
  const profile = useProfile(username);
  const ready = username ? profile.isSuccess : Boolean(session?.profile);
  const { data: s, isLoading } = useStats(username, ready);
  const owner = profile.data?.profile;

  if (!username && session && !session.profile) {
    return (
      <>
        <Header />
        <main className="mx-auto max-w-xl px-6 py-24 text-center">
          <p className="text-lg font-semibold">Entra para ver tus estadísticas</p>
          <Link href="/entrar" className="text-accent text-sm mt-3 inline-block">Entrar</Link>
        </main>
      </>
    );
  }

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-4 sm:px-6 py-10 flex flex-col gap-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Estadísticas</h1>
          <p className="text-ink-400 text-sm mt-1">
            {username && owner && !profile.data?.isOwner ? (
              <>
                De <Link href={`/u/${owner.username}`} className="text-accent">{owner.displayName || `@${owner.username}`}</Link>, en números.
              </>
            ) : (
              "Lo que has visto, en números."
            )}
          </p>
        </div>

        {username && profile.isError ? (
          <p className="text-ink-400">Este perfil no existe o es privado.</p>
        ) : isLoading || !s ? (
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {Array.from({ length: 8 }, (_, i) => (
              <div key={i} className="h-24 rounded-2xl skeleton" />
            ))}
          </div>
        ) : (
          <>
            <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
              <Tile label="Vistas" value={s.byStatus.watched} hero />
              <Tile label="Pendientes" value={s.byStatus.pending} />
              <Tile label="Viendo" value={s.byStatus.watching} />
              <Tile label="Favoritas" value={s.favorites} />
              <Tile
                label="Puntuación media (vistas)"
                value={s.averageScoreWatched !== null ? (s.averageScoreWatched / 10).toFixed(1) : "—"}
                hint="de 10, según AniList/TMDB"
              />
              <Tile label="Mi calificación media" value={s.averagePersonalRating ?? "—"} hint="de 10" />
              <Tile label="Anime" value={s.byKind.anime} hint={`${s.byKind.movie} películas · ${s.byKind.series} series`} />
              <Tile label="Total en la lista" value={s.total} />
            </div>

            <div className="grid lg:grid-cols-5 gap-6">
              <Panel title="Géneros que más has visto" className="lg:col-span-2">
                <GenreBars data={s.watchedGenres.slice(0, 12)} />
              </Panel>
              <Panel title="Vistas por año de estreno" className="lg:col-span-3">
                <YearColumns data={s.byYear} />
              </Panel>
            </div>

            <p className="text-xs text-ink-500">
              Tipos: {Object.entries(s.byKind).map(([k, v]) => `${KIND_LABELS[k as keyof typeof KIND_LABELS]} ${v}`).join(" · ")}
            </p>
          </>
        )}
      </main>
    </>
  );
}

function Tile({ label, value, hint, hero }: { label: string; value: number | string; hint?: string; hero?: boolean }) {
  return (
    <div className="rounded-2xl border border-ink-700/70 bg-ink-900/70 px-4 py-3.5">
      <p className="text-xs text-ink-400">{label}</p>
      <p className={`font-semibold tabular-nums tracking-tight ${hero ? "text-4xl text-accent" : "text-3xl"}`}>
        {typeof value === "number" ? value.toLocaleString("es") : value}
      </p>
      {hint && <p className="text-[11px] text-ink-500 mt-0.5">{hint}</p>}
    </div>
  );
}

function Panel({ title, children, className }: { title: string; children: React.ReactNode; className?: string }) {
  return (
    <section className={`rounded-2xl border border-ink-700/70 bg-ink-900/70 p-5 ${className ?? ""}`}>
      <h2 className="text-sm font-semibold mb-4">{title}</h2>
      {children}
    </section>
  );
}

function Empty() {
  return <p className="text-sm text-ink-400 py-10 text-center">Se llena cuando tus títulos vistos tengan datos.</p>;
}

/** Ranked horizontal bars, one hue, value labels in text ink. */
function GenreBars({ data }: { data: { genre: string; count: number }[] }) {
  if (!data.length) return <Empty />;
  const max = Math.max(...data.map((d) => d.count));
  return (
    <ul className="flex flex-col gap-2.5" aria-label="Géneros más vistos">
      {data.map((d) => (
        <li key={d.genre} className="grid grid-cols-[7.5rem_1fr_2.5rem] items-center gap-3 text-sm group" title={`${d.genre}: ${d.count} títulos`}>
          <span className="truncate text-ink-200">{d.genre}</span>
          <span className="h-3 rounded-r-[4px] bg-accent/85 group-hover:bg-accent transition-colors" style={{ width: `${(d.count / max) * 100}%` }} />
          <span className="text-right tabular-nums text-ink-300 font-mono text-xs">{d.count}</span>
        </li>
      ))}
    </ul>
  );
}

/** Column chart by release year with a hover tooltip. */
function YearColumns({ data }: { data: { year: number; count: number }[] }) {
  const [hover, setHover] = useState<number | null>(null);
  if (!data.length) return <Empty />;
  const min = data[0].year;
  const maxYear = data[data.length - 1].year;
  const byYear = new Map(data.map((d) => [d.year, d.count]));
  const years = Array.from({ length: maxYear - min + 1 }, (_, i) => min + i);
  const max = Math.max(...data.map((d) => d.count));
  const ticks = [0, Math.round(max / 2), max];
  const active = hover !== null ? { year: hover, count: byYear.get(hover) ?? 0 } : null;

  return (
    <div>
      <div className="h-5 text-xs text-ink-300 tabular-nums">
        {active ? (
          <>
            <b className="text-ink-100">{active.year}</b> · {active.count} {active.count === 1 ? "título" : "títulos"}
          </>
        ) : (
          <span className="text-ink-500">Pasa el cursor por las barras</span>
        )}
      </div>
      <div className="relative mt-2 flex">
        <div className="flex flex-col justify-between h-48 pr-2 text-[10px] text-ink-500 tabular-nums text-right w-7">
          {[...ticks].reverse().map((t) => (
            <span key={t}>{t}</span>
          ))}
        </div>
        <div className="relative flex-1 h-48">
          {ticks.map((t) => (
            <div key={t} className="absolute inset-x-0 border-t border-ink-800" style={{ bottom: `${(t / max) * 100}%` }} />
          ))}
          <div className="absolute inset-0 flex items-end gap-[2px]" onMouseLeave={() => setHover(null)} role="img" aria-label="Títulos vistos por año de estreno">
            {years.map((y) => {
              const c = byYear.get(y) ?? 0;
              return (
                <div key={y} className="flex-1 h-full flex items-end cursor-crosshair" onMouseEnter={() => setHover(y)}>
                  <div
                    className={`w-full rounded-t-[4px] transition-colors ${hover === y ? "bg-accent" : "bg-accent/70"}`}
                    style={{ height: c ? `${Math.max((c / max) * 100, 2)}%` : 0 }}
                  />
                </div>
              );
            })}
          </div>
        </div>
      </div>
      <div className="ml-9 mt-1.5 flex justify-between text-[10px] text-ink-500 tabular-nums">
        <span>{min}</span>
        <span>{Math.round((min + maxYear) / 2)}</span>
        <span>{maxYear}</span>
      </div>
      <details className="mt-3 text-xs text-ink-400">
        <summary className="cursor-pointer">Ver como tabla</summary>
        <table className="mt-2 w-full tabular-nums">
          <tbody>
            {data.map((d) => (
              <tr key={d.year} className="border-t border-ink-800">
                <td className="py-1">{d.year}</td>
                <td className="py-1 text-right">{d.count}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}
