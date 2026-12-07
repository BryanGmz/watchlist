"use client";

import { ArrowRight, ClipboardPaste, ListChecks, Share2, Sparkles } from "lucide-react";
import Link from "next/link";
import { Button } from "@/components/ui/button";

const STEPS = [
  {
    icon: ClipboardPaste,
    title: "Pega tu lista como la tengas",
    text: "Un título por línea, en romaji, inglés o español. Con notas, temporadas o enlaces: se entiende.",
  },
  {
    icon: Sparkles,
    title: "Se completa sola",
    text: "Portada, géneros, año y puntuación desde AniList y TMDB. Lo dudoso queda para que lo confirmes.",
  },
  {
    icon: ListChecks,
    title: "Pendientes, viendo y vistas",
    text: "Ordena por mejor valoradas, filtra por género, marca favoritas, lleva el episodio y tu nota.",
  },
  {
    icon: Share2,
    title: "Compártela si quieres",
    text: "Tu perfil público en modo lectura, o privado. Cada quien tiene su propia lista.",
  },
];

const HUES = [18, 210, 330, 150, 265, 45, 190, 0];

export function Landing() {
  return (
    <main className="mx-auto max-w-6xl px-5 sm:px-8 py-10 sm:py-16">
      <nav className="flex items-center justify-between">
        <span className="flex items-center gap-2.5">
          <span className="grid place-items-center size-9 rounded-xl bg-accent text-ink-950 font-black text-lg leading-none">W</span>
          <span className="font-semibold tracking-tight text-lg">Watchlist</span>
        </span>
        <Link href="/entrar">
          <Button variant="ghost" size="sm">Entrar</Button>
        </Link>
      </nav>

      <section className="mt-16 sm:mt-24 grid lg:grid-cols-[1.1fr_1fr] gap-12 items-center">
        <div>
          <p className="text-accent text-sm font-semibold tracking-wide uppercase">Anime · películas · series</p>
          <h1 className="mt-3 text-4xl sm:text-6xl font-bold tracking-tight leading-[1.05]">
            Todo lo que viste
            <br />y lo que te falta,
            <br />
            <span className="text-accent">en un solo lugar.</span>
          </h1>
          <p className="mt-5 text-ink-300 text-lg max-w-md">
            Lleva el control de tus pendientes sin hojas de cálculo ni búsquedas eternas.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/entrar?modo=registro">
              <Button variant="primary" className="h-12 px-6 text-base">
                Crear mi lista <ArrowRight className="size-4" />
              </Button>
            </Link>
            <Link href="/entrar">
              <Button variant="secondary" className="h-12 px-6 text-base">Ya tengo cuenta</Button>
            </Link>
          </div>
        </div>

        <div aria-hidden className="relative h-[360px] sm:h-[420px]">
          {HUES.map((h, i) => (
            <div
              key={i}
              className="absolute w-28 sm:w-36 aspect-[2/3] rounded-2xl ring-1 ring-white/10 shadow-2xl"
              style={{
                left: `${(i % 4) * 24 + (i > 3 ? 10 : 0)}%`,
                top: `${i > 3 ? 42 : 4 + (i % 2) * 8}%`,
                transform: `rotate(${(i % 3) - 1 * 3}deg)`,
                background: `linear-gradient(160deg, hsl(${h} 60% 45%), hsl(${h} 50% 12%))`,
              }}
            >
              <div className="absolute top-2 left-2 rounded-md bg-black/50 px-1.5 py-0.5 text-[10px] font-mono text-good">
                ★ {(9.2 - i * 0.2).toFixed(1)}
              </div>
            </div>
          ))}
        </div>
      </section>

      <section className="mt-20 grid sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {STEPS.map((s) => (
          <div key={s.title} className="rounded-2xl border border-ink-700/70 bg-ink-900/60 p-5">
            <s.icon className="size-5 text-accent" />
            <h2 className="mt-3 font-semibold">{s.title}</h2>
            <p className="mt-1.5 text-sm text-ink-400 leading-relaxed">{s.text}</p>
          </div>
        ))}
      </section>
    </main>
  );
}
