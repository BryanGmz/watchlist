"use client";

import { useMutation, useQuery } from "@tanstack/react-query";
import { Search } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api-client";
import { errorMessage, useInvalidateLibrary } from "@/lib/queries";
import { useDebounced } from "@/lib/use-debounced";
import type { MatchCandidate, Title } from "@/shared/domain";
import { CandidateList } from "./candidate-list";

/** Lets the owner pick the correct catalog entry for a title. */
export function MatchDialog({
  open,
  onOpenChange,
  title,
  onResolved,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  title: Title;
  onResolved: (id: string) => void;
}) {
  const [q, setQ] = useState("");
  const debounced = useDebounced(q.trim(), 400);
  const invalidate = useInvalidateLibrary();
  const [picking, setPicking] = useState<string | null>(null);

  const search = useQuery({
    queryKey: ["match-search", title.id, debounced],
    queryFn: () => api.candidates(title.id, debounced),
    enabled: open && debounced.length >= 2,
  });

  const pick = useMutation({
    mutationFn: (c: MatchCandidate) => api.setMatch(title.id, { source: c.source, externalId: c.externalId, tmdbMediaType: c.tmdbMediaType ?? null }),
    onMutate: (c) => setPicking(`${c.source}:${c.externalId}`),
    onSuccess: (res) => {
      toast.success(res.mergedInto ? "Ya estaba en tu lista: se combinaron las dos entradas" : "Coincidencia actualizada");
      invalidate();
      onResolved(res.mergedInto ?? res.title.id);
    },
    onError: (e) => toast.error(errorMessage(e)),
    onSettled: () => setPicking(null),
  });

  const items = debounced.length >= 2 ? (search.data ?? []) : title.matchCandidates;

  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="¿Cuál es el título correcto?" description={title.rawInput ? `Tu línea: «${title.rawInput}»` : undefined}>
      <div className="p-5 pt-4 flex flex-col gap-3 min-h-0">
        <div className="relative">
          <Search className="size-4 absolute left-3 top-3 text-ink-400" />
          <Input
            autoFocus
            className="pl-9"
            placeholder="Buscar otro nombre (inglés, japonés, español)…"
            value={q}
            onChange={(e) => setQ(e.target.value)}
          />
        </div>
        <div className="overflow-y-auto max-h-[55dvh] -mx-1 px-1">
          {search.isFetching ? (
            <p className="text-sm text-ink-400 py-6 text-center">Buscando…</p>
          ) : items.length === 0 ? (
            <p className="text-sm text-ink-400 py-6 text-center">
              {debounced.length >= 2 ? "Sin resultados. Prueba con otro nombre." : "No hay sugerencias guardadas. Escribe para buscar."}
            </p>
          ) : (
            <CandidateList items={items} onPick={(c) => pick.mutate(c)} pickingId={picking} showConfidence={debounced.length < 2} />
          )}
        </div>
      </div>
    </Dialog>
  );
}
