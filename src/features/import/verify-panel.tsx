"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { ArrowUpRight, ListChecks, RotateCcw, Undo2 } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { Segmented } from "@/components/ui/segmented";
import { api } from "@/lib/api-client";
import { errorMessage, useInvalidateLibrary } from "@/lib/queries";

type Filter = "missing" | "merged";

/** "Verificar mi lista": every original line, and where it ended up. */
export function VerifyPanel({ onRestored }: { onRestored: () => void }) {
  const [filter, setFilter] = useState<Filter>("missing");
  const invalidate = useInvalidateLibrary();
  const report = useQuery({ queryKey: ["import-verify"], queryFn: api.importVerify });

  const restore = useMutation({
    mutationFn: (keys: string[]) => api.importRestore(keys),
    onSuccess: (r) => {
      toast.success(r.restored ? `${r.restored} líneas restauradas. Dale a «Continuar» para identificarlas.` : "No había nada que restaurar");
      report.refetch();
      invalidate();
      onRestored();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const requeueAll = useMutation({
    mutationFn: () => api.importRequeue(["matched", "needs_review", "not_found"]),
    onSuccess: (r) => {
      toast.success(`${r.requeued} títulos vuelven a la cola. Tus estados y notas no se tocan.`);
      invalidate();
      onRestored();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const data = report.data;
  const items = (data?.items ?? []).filter((i) => i.state === filter);
  const c = data?.counts;

  return (
    <section className="rounded-2xl border border-ink-700/70 bg-ink-900/60 p-5">
      <div className="flex items-center gap-3 mb-1">
        <ListChecks className="size-5 text-accent" />
        <h2 className="font-semibold">Verificar mi lista</h2>
      </div>
      <p className="text-sm text-ink-300">Cada línea de tus listas originales y dónde quedó.</p>

      {report.isLoading || !data || !c ? (
        <div className="mt-4 h-20 rounded-xl skeleton" />
      ) : (
        <>
          <div className="mt-4 grid grid-cols-2 sm:grid-cols-5 gap-2 text-sm">
            <Count label="Líneas originales" value={data.lines} />
            <Count label="En tu lista" value={c.ok + c.review + c.not_found + c.unprocessed} className="text-good" />
            <Count label="Fusionadas" value={c.merged} />
            <Count label="Faltan" value={c.missing} className={c.missing ? "text-low" : undefined} />
            <Count label="Por revisar" value={c.review + c.not_found} className="text-mid" />
          </div>

          {(c.missing > 0 || c.merged > 0) && (
            <div className="mt-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Segmented
                  size="sm"
                  value={filter}
                  onChange={setFilter}
                  options={[
                    { value: "missing", label: "Faltan", count: c.missing },
                    { value: "merged", label: "Fusionadas", count: c.merged },
                  ]}
                />
                {items.length > 0 && (
                  <Button size="sm" variant="primary" disabled={restore.isPending} onClick={() => restore.mutate(items.map((i) => i.importKey))}>
                    <Undo2 className="size-3.5" />
                    {filter === "missing" ? `Restaurar las ${items.length}` : `Separar las ${items.length}`}
                  </Button>
                )}
              </div>
              <ul className="mt-3 max-h-80 overflow-y-auto divide-y divide-ink-800 rounded-xl border border-ink-700/70 text-sm">
                {items.length === 0 ? (
                  <li className="px-4 py-6 text-center text-ink-400">Nada por aquí.</li>
                ) : (
                  items.map((i) => (
                    <li key={i.importKey} className="flex items-center gap-3 px-4 py-2">
                      <span className={cn("text-[10px] uppercase tracking-wider rounded px-1.5 py-0.5 shrink-0", i.list === "watched" ? "bg-good/15 text-good" : "bg-accent-soft text-accent")}>
                        {i.list === "watched" ? "Vista" : i.list === "watching" ? "Viendo" : "Pend."}
                      </span>
                      <span className="truncate flex-1">{i.rawInput}</span>
                      {i.state === "merged" && i.titleId && (
                        <Link href={`/?t=${i.titleId}`} className="hidden sm:inline-flex items-center gap-1 text-xs text-ink-400 hover:text-accent truncate max-w-[40%]">
                          → {i.titleDisplay} <ArrowUpRight className="size-3" />
                        </Link>
                      )}
                      <button
                        className="text-xs text-accent hover:underline shrink-0 cursor-pointer disabled:opacity-50"
                        disabled={restore.isPending}
                        onClick={() => restore.mutate([i.importKey])}
                      >
                        {i.state === "missing" ? "Restaurar" : "Separar"}
                      </button>
                    </li>
                  ))
                )}
              </ul>
              <p className="text-xs text-ink-500 mt-2">
                «Faltan» son líneas que se fusionaron antes de esta corrección (sin registro). Al restaurarlas se vuelven a identificar con las reglas nuevas; si de verdad eran repetidas, quedarán en «Por revisar» como posible duplicado.
              </p>
            </div>
          )}

          <div className="mt-5 border-t border-ink-800 pt-4">
            <Button
              size="sm"
              variant="ghost"
              disabled={requeueAll.isPending}
              onClick={() => {
                if (confirm("¿Volver a identificar todos los títulos identificados automáticamente? Tus estados, notas y calificaciones no cambian. Tarda como la primera vez.")) requeueAll.mutate();
              }}
            >
              <RotateCcw className="size-3.5" /> Volver a identificar todo con las reglas nuevas
            </Button>
          </div>
        </>
      )}
    </section>
  );
}

function Count({ label, value, className }: { label: string; value: number; className?: string }) {
  return (
    <div className="rounded-xl bg-ink-850 border border-ink-700/70 px-3 py-2">
      <p className="text-[11px] uppercase tracking-wider text-ink-400">{label}</p>
      <p className={cn("text-xl font-semibold tabular-nums", className)}>{value}</p>
    </div>
  );
}
