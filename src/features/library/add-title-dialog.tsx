"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { CheckCircle2, CircleAlert, Loader2, Search } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input, Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { api, ApiError } from "@/lib/api-client";
import { errorMessage, useInvalidateLibrary } from "@/lib/queries";
import { useDebounced } from "@/lib/use-debounced";
import type { MatchCandidate, TitleStatus } from "@/shared/domain";
import { STATUS_SINGULAR } from "@/shared/labels";
import { CandidateList } from "./candidate-list";

type Mode = "search" | "bulk";
type Scope = "all" | "anime" | "other";
const STATUSES: TitleStatus[] = ["pending", "watching", "watched"];

interface BulkRow {
  line: string;
  state: "waiting" | "working" | "ok" | "review" | "error";
  message?: string;
}

export function AddTitleDialog({
  open,
  onOpenChange,
  defaultStatus,
  onOpenTitle,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  defaultStatus: TitleStatus;
  onOpenTitle: (id: string) => void;
}) {
  const [mode, setMode] = useState<Mode>("search");
  const [status, setStatus] = useState<TitleStatus>(defaultStatus === "dropped" ? "pending" : defaultStatus);
  const [scope, setScope] = useState<Scope>("all");
  const [q, setQ] = useState("");
  const debounced = useDebounced(q.trim(), 400);
  const [picking, setPicking] = useState<string | null>(null);
  const [bulkText, setBulkText] = useState("");
  const [rows, setRows] = useState<BulkRow[]>([]);
  const invalidate = useInvalidateLibrary();

  const search = useQuery({
    queryKey: ["catalog-search", debounced, scope],
    queryFn: () => api.search(debounced, scope),
    enabled: open && mode === "search" && debounced.length >= 2,
    staleTime: 5 * 60_000,
  });

  const add = useMutation({
    mutationFn: (c: MatchCandidate) =>
      api.createFromRef({ source: c.source, externalId: c.externalId, tmdbMediaType: c.tmdbMediaType ?? null, status }),
    onMutate: (c) => setPicking(`${c.source}:${c.externalId}`),
    onSuccess: (t) => {
      toast.success(`«${t.titleDisplay}» agregada a ${STATUS_SINGULAR[status].toLowerCase()}`, {
        action: { label: "Ver", onClick: () => onOpenTitle(t.id) },
      });
      invalidate();
    },
    onError: (e) => {
      const existingId = e instanceof ApiError && e.status === 409 ? (e.details as { id?: string } | null)?.id : undefined;
      toast.error(errorMessage(e), existingId ? { action: { label: "Abrir", onClick: () => onOpenTitle(existingId) } } : undefined);
    },
    onSettled: () => setPicking(null),
  });

  async function runBulk() {
    const lines = bulkText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    if (!lines.length) return;
    const initial: BulkRow[] = lines.map((line) => ({ line, state: "waiting" }));
    setRows(initial);
    for (let i = 0; i < lines.length; i++) {
      setRows((r) => r.map((row, j) => (j === i ? { ...row, state: "working" } : row)));
      try {
        const t = await api.createFromQuery(lines[i], status);
        const review = t.matchStatus === "needs_review" || t.matchStatus === "not_found";
        setRows((r) =>
          r.map((row, j) =>
            j === i ? { ...row, state: review ? "review" : "ok", message: review ? `Revisar: ${t.titleDisplay}` : t.titleDisplay } : row,
          ),
        );
      } catch (e) {
        setRows((r) => r.map((row, j) => (j === i ? { ...row, state: "error", message: errorMessage(e) } : row)));
      }
    }
    invalidate();
    setBulkText("");
  }
  const bulkRunning = rows.some((r) => r.state === "working" || r.state === "waiting");

  return (
    <Dialog
      open={open}
      onOpenChange={onOpenChange}
      title="Agregar a tu lista"
      description="Busca un título y los datos (portada, géneros, año, puntuación) se completan solos."
      className="max-w-2xl"
    >
      <div className="px-5 pt-4 pb-5 flex flex-col gap-3 min-h-0">
        <div className="flex flex-wrap items-center gap-2 justify-between">
          <Segmented
            size="sm"
            value={mode}
            onChange={setMode}
            options={[
              { value: "search", label: "Buscar" },
              { value: "bulk", label: "Pegar varios" },
            ]}
          />
          <div className="flex items-center gap-2 text-xs text-ink-400">
            Agregar como
            <Segmented size="sm" value={status} onChange={setStatus} options={STATUSES.map((s) => ({ value: s, label: STATUS_SINGULAR[s] }))} />
          </div>
        </div>

        {mode === "search" ? (
          <>
            <div className="flex gap-2">
              <div className="relative flex-1">
                <Search className="size-4 absolute left-3 top-3 text-ink-400" />
                <Input
                  autoFocus
                  value={q}
                  onChange={(e) => setQ(e.target.value)}
                  placeholder="Ej. Frieren, Spy x Family, Blue Eye Samurai…"
                  className="pl-9"
                />
              </div>
            </div>
            <Segmented
              size="sm"
              value={scope}
              onChange={setScope}
              className="self-start"
              options={[
                { value: "all", label: "Todo" },
                { value: "anime", label: "Anime" },
                { value: "other", label: "Pelis y series" },
              ]}
            />
            <div className="overflow-y-auto max-h-[52dvh] -mx-1 px-1">
              {debounced.length < 2 ? (
                <p className="text-sm text-ink-400 py-8 text-center">Escribe al menos 2 letras.</p>
              ) : search.isFetching ? (
                <div className="py-8 grid place-items-center text-ink-400">
                  <Loader2 className="size-5 animate-spin" />
                </div>
              ) : search.isError ? (
                <p className="text-sm text-low py-8 text-center">{errorMessage(search.error)}</p>
              ) : (search.data ?? []).length === 0 ? (
                <p className="text-sm text-ink-400 py-8 text-center">Sin resultados. Prueba con el nombre en inglés o japonés.</p>
              ) : (
                <CandidateList items={search.data ?? []} onPick={(c) => add.mutate(c)} pickingId={picking} actionLabel="Agregar" />
              )}
            </div>
          </>
        ) : (
          <>
            <Textarea
              value={bulkText}
              onChange={(e) => setBulkText(e.target.value)}
              placeholder={"Un título por línea:\nDungeon Meshi\nSamurái de ojos azules\nKusuriya no Hitorigoto 2nd Season"}
              className="min-h-36 font-mono text-xs"
              disabled={bulkRunning}
            />
            <Button variant="primary" onClick={runBulk} disabled={bulkRunning || !bulkText.trim()} className="self-end">
              {bulkRunning ? <Loader2 className="size-4 animate-spin" /> : null}
              Agregar y completar datos
            </Button>
            {rows.length > 0 && (
              <ul className="max-h-60 overflow-y-auto text-sm divide-y divide-ink-800 rounded-xl border border-ink-700/70">
                {rows.map((r, i) => (
                  <li key={i} className="flex items-center gap-2 px-3 py-2">
                    {r.state === "ok" ? (
                      <CheckCircle2 className="size-4 text-good shrink-0" />
                    ) : r.state === "review" || r.state === "error" ? (
                      <CircleAlert className={`size-4 shrink-0 ${r.state === "error" ? "text-low" : "text-mid"}`} />
                    ) : (
                      <Loader2 className={`size-4 shrink-0 text-ink-400 ${r.state === "working" ? "animate-spin" : ""}`} />
                    )}
                    <span className="truncate text-ink-300">{r.line}</span>
                    {r.message && <span className="ml-auto truncate text-xs text-ink-400 max-w-[50%]">{r.message}</span>}
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </div>
    </Dialog>
  );
}
