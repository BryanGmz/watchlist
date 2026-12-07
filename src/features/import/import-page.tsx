"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, CircleHelp, Combine, History, Pause, Play, RotateCcw, Sparkles } from "lucide-react";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Header } from "@/features/library/header";
import { api, type BatchResult } from "@/lib/api-client";
import { PasteImport } from "./paste-import";
import { VerifyPanel } from "./verify-panel";
import { errorMessage, keys, useInvalidateLibrary, useSession, useStats } from "@/lib/queries";

type LogItem = BatchResult["items"][number];

const STATUS_UI: Record<string, { label: string; icon: typeof CheckCircle2; className: string }> = {
  matched: { label: "Identificado", icon: CheckCircle2, className: "text-good" },
  manual: { label: "Identificado", icon: CheckCircle2, className: "text-good" },
  merged: { label: "Duplicado combinado", icon: Combine, className: "text-ink-300" },
  needs_review: { label: "Revisar", icon: CircleHelp, className: "text-mid" },
  not_found: { label: "No encontrado", icon: CircleAlert, className: "text-low" },
};

export function ImportPage() {
  const { data: session, isLoading: sessionLoading } = useSession();
  const { data: stats, refetch } = useStats();
  const invalidate = useInvalidateLibrary();
  const [running, setRunning] = useState(false);
  const [waitUntil, setWaitUntil] = useState<number | null>(null);
  const [now, setNow] = useState(0);
  const [log, setLog] = useState<LogItem[]>([]);
  const [error, setError] = useState<string | null>(null);
  const runningRef = useRef(false);

  const qc = useQueryClient();
  const history = useQuery({ queryKey: ["import-history"], queryFn: api.importHistory, enabled: Boolean(session?.profile) });
  const refreshAll = () => {
    refetch();
    history.refetch();
    qc.invalidateQueries({ queryKey: ["import-verify"] });
  };

  const claim = useMutation({
    mutationFn: api.claimLegacy,
    onSuccess: (r) => {
      toast.success(`${r.entries} títulos traídos a tu cuenta`);
      qc.invalidateQueries({ queryKey: keys.session });
      refreshAll();
      invalidate();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const requeue = useMutation({
    mutationFn: () => api.importRequeue(["not_found"]),
    onSuccess: (r) => {
      toast.success(`${r.requeued} títulos vuelven a la cola`);
      refetch();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  useEffect(() => {
    if (!waitUntil) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [waitUntil]);

  async function loop() {
    runningRef.current = true;
    setRunning(true);
    setError(null);
    let failures = 0;
    while (runningRef.current) {
      try {
        const r = await api.importRun(4);
        failures = 0;
        if (r.items.length) setLog((l) => [...r.items, ...l].slice(0, 200));
        refetch();
        if (r.done) {
          toast.success("¡Importación completa!");
          invalidate();
          break;
        }
        if (r.retryAfterMs) {
          const until = Date.now() + r.retryAfterMs;
          setNow(Date.now());
          setWaitUntil(until);
          await new Promise((res) => setTimeout(res, r.retryAfterMs ?? 0));
          setWaitUntil(null);
        } else {
          // Stay under AniList's rate limit (~30 requests/min).
          await new Promise((res) => setTimeout(res, 2200));
        }
      } catch (e) {
        failures++;
        setError(errorMessage(e));
        if (failures >= 3) break;
        await new Promise((res) => setTimeout(res, 5000));
      }
    }
    runningRef.current = false;
    setRunning(false);
    invalidate();
  }

  if (sessionLoading) return <Header />;
  if (!session?.profile) {
    return (
      <>
        <Header />
        <main className="mx-auto max-w-xl px-6 py-24 text-center">
          <p className="text-lg font-semibold">Entra para importar tu lista</p>
          <Link href="/entrar" className="text-accent text-sm mt-3 inline-block">Entrar o crear cuenta</Link>
        </main>
      </>
    );
  }

  const m = stats?.byMatch;
  const total = stats?.total ?? 0;
  const done = total - (m?.unprocessed ?? 0);
  const pct = total ? Math.round((done / total) * 100) : 0;
  const waitSec = waitUntil ? Math.max(0, Math.ceil((waitUntil - now) / 1000)) : 0;

  return (
    <>
      <Header />
      <main className="mx-auto max-w-4xl px-4 sm:px-6 py-10 flex flex-col gap-6">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Importar</h1>
          <p className="text-ink-400 text-sm mt-1">
            Pega tu lista y la completo con portada, géneros, año y puntuación desde AniList y TMDB.
          </p>
        </div>

        {session.legacyAvailable && (
          <section className="rounded-2xl border border-accent/40 bg-accent-soft p-5">
            <div className="flex items-center gap-3">
              <Sparkles className="size-5 text-accent" />
              <h2 className="font-semibold">Trae tu biblioteca anterior</h2>
            </div>
            <p className="text-sm text-ink-200 mt-2">
              Tu lista de antes de las cuentas (con portadas, estados, notas y calificaciones) puede pasar a esta cuenta. Solo se hace una vez.
            </p>
            <Button variant="primary" className="mt-3" disabled={claim.isPending} onClick={() => claim.mutate()}>
              {claim.isPending ? "Trayendo…" : "Traer mi biblioteca"}
            </Button>
          </section>
        )}

        <Step n={1} title="Pega o sube tu lista" done={total > 0}>
          <PasteImport onImported={refreshAll} />
          {(history.data?.length ?? 0) > 0 && (
            <div className="mt-4 text-xs text-ink-400">
              <p className="flex items-center gap-1.5 mb-1.5">
                <History className="size-3.5" /> Tus importaciones
              </p>
              <ul className="space-y-1">
                {history.data?.slice(0, 5).map((h) => (
                  <li key={h.id} className="flex justify-between gap-3">
                    <span className="truncate text-ink-300">{h.label}</span>
                    <span className="shrink-0 tabular-nums">{new Date(h.createdAt).toLocaleDateString("es")}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </Step>

        <Step n={2} title="Completar datos automáticamente" done={total > 0 && (m?.unprocessed ?? 0) === 0}>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-sm">
            <Stat label="Identificados" value={(m?.matched ?? 0) + (m?.manual ?? 0)} className="text-good" />
            <Stat label="Por revisar" value={m?.needs_review ?? 0} className="text-mid" />
            <Stat label="No encontrados" value={m?.not_found ?? 0} className="text-low" />
            <Stat label="En cola" value={m?.unprocessed ?? 0} />
          </div>
          <div className="mt-4 h-2.5 rounded-full bg-ink-800 overflow-hidden" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
            <div className="h-full bg-gradient-to-r from-accent to-accent-strong transition-[width] duration-700" style={{ width: `${pct}%` }} />
          </div>
          <p className="text-xs text-ink-400 mt-1.5 tabular-nums">
            {done} de {total} · {pct}%
            {running && !waitSec ? " · trabajando…" : ""}
            {waitSec ? ` · AniList pidió una pausa, sigo en ${waitSec}s` : ""}
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            {running ? (
              <Button variant="secondary" onClick={() => (runningRef.current = false)}>
                <Pause className="size-4" /> Pausar
              </Button>
            ) : (
              <Button variant="primary" onClick={loop} disabled={!total || (m?.unprocessed ?? 0) === 0}>
                <Play className="size-4" /> {done > 0 && done < total ? "Continuar" : "Empezar"}
              </Button>
            )}
            {(m?.not_found ?? 0) > 0 && !running && (
              <Button variant="ghost" onClick={() => requeue.mutate()} disabled={requeue.isPending}>
                <RotateCcw className="size-4" /> Reintentar no encontrados
              </Button>
            )}
          </div>
          <p className="text-xs text-ink-500 mt-3">
            Deja esta pestaña abierta mientras trabaja (unos 15–30 min para ~1000 títulos). Si la cierras, retoma donde quedó.
          </p>
          {error && <p className="text-sm text-low mt-2">{error}</p>}
        </Step>

        <Step n={3} title="Revisar lo dudoso" done={false}>
          <p className="text-sm text-ink-300">
            Los títulos con coincidencia dudosa o no encontrados quedan marcados. Ábrelos y elige el correcto con un clic.
          </p>
          <Link href="/?review=1" className="inline-block mt-3">
            <Button variant="secondary">
              <CircleHelp className="size-4" /> Ir a «Por revisar» ({(m?.needs_review ?? 0) + (m?.not_found ?? 0)})
            </Button>
          </Link>
        </Step>

        {(history.data?.length ?? 0) > 0 && <VerifyPanel onRestored={refreshAll} />}

        {log.length > 0 && (
          <section className="rounded-2xl border border-ink-700/70 overflow-hidden">
            <h2 className="px-4 py-3 text-sm font-semibold border-b border-ink-800 bg-ink-900">Actividad reciente</h2>
            <ul className="max-h-96 overflow-y-auto divide-y divide-ink-800 text-sm">
              {log.map((item, i) => {
                const ui = STATUS_UI[item.status] ?? STATUS_UI.not_found;
                return (
                  <li key={`${item.id}-${i}`} className="flex items-center gap-3 px-4 py-2">
                    <ui.icon className={cn("size-4 shrink-0", ui.className)} />
                    <span className="truncate text-ink-400 w-2/5">{item.input}</span>
                    <span className="truncate flex-1">{item.status === "not_found" ? "—" : item.title}</span>
                    <span className={cn("text-xs shrink-0", ui.className)}>{ui.label}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        )}
      </main>
    </>
  );
}

function Step({ n, title, done, children }: { n: number; title: string; done: boolean; children: React.ReactNode }) {
  return (
    <section className="rounded-2xl border border-ink-700/70 bg-ink-900/60 p-5">
      <div className="flex items-center gap-3 mb-3">
        <span className={cn("grid place-items-center size-7 rounded-full text-sm font-bold", done ? "bg-good text-ink-950" : "bg-ink-700 text-ink-100")}>
          {done ? <CheckCircle2 className="size-4" /> : n}
        </span>
        <h2 className="font-semibold">{title}</h2>
      </div>
      {children}
    </section>
  );
}

function Stat({ label, value, className }: { label: string; value: number; className?: string }) {
  return (
    <div className="rounded-xl bg-ink-850 border border-ink-700/70 px-3 py-2">
      <p className="text-[11px] uppercase tracking-wider text-ink-400">{label}</p>
      <p className={cn("text-xl font-semibold tabular-nums", className)}>{value}</p>
    </div>
  );
}
