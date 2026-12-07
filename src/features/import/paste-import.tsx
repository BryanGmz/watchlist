"use client";

import { useMutation } from "@tanstack/react-query";
import { Eye, FileUp, Upload } from "lucide-react";
import { useRef, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { api, type ImportList, type ImportPreview } from "@/lib/api-client";
import { errorMessage, useInvalidateLibrary } from "@/lib/queries";
import { STATUS_SINGULAR } from "@/shared/labels";

/** Paste or upload a list (one title per line) into your own library. */
export function PasteImport({ onImported }: { onImported: () => void }) {
  const [text, setText] = useState("");
  const [list, setList] = useState<ImportList>("pending");
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const invalidate = useInvalidateLibrary();

  const doPreview = useMutation({
    mutationFn: () => api.importPreview(text, list),
    onSuccess: setPreview,
    onError: (e) => toast.error(errorMessage(e)),
  });

  const doImport = useMutation({
    mutationFn: () => api.importCreate(text, list),
    onSuccess: (r) => {
      toast.success(
        r.newEntries
          ? `${r.newEntries} títulos agregados${r.alreadyImported ? ` (${r.alreadyImported} ya estaban)` : ""}. Ahora complétalos abajo.`
          : "Esas líneas ya estaban importadas",
      );
      setText("");
      setPreview(null);
      invalidate();
      onImported();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const lineCount = text.split(/\r?\n/).filter((l) => l.trim()).length;

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap items-center gap-2 justify-between">
        <div className="flex items-center gap-2 text-sm text-ink-300">
          Estas líneas son
          <Segmented
            size="sm"
            value={list}
            onChange={(v) => {
              setList(v);
              setPreview(null);
            }}
            options={[
              { value: "pending", label: "Pendientes" },
              { value: "watching", label: "Viendo" },
              { value: "watched", label: "Vistas" },
            ]}
          />
        </div>
        <Button size="sm" variant="ghost" onClick={() => fileRef.current?.click()}>
          <FileUp className="size-3.5" /> Subir .txt
        </Button>
        <input
          ref={fileRef}
          type="file"
          accept=".txt,.csv,text/plain"
          hidden
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (!f) return;
            setText(await f.text());
            setPreview(null);
            e.target.value = "";
          }}
        />
      </div>
      <Textarea
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          setPreview(null);
        }}
        className="min-h-44 font-mono text-xs"
        placeholder={"Un título por línea. Puedes incluir notas o temporadas:\n\nFrieren\nKaguya-sama wa Kokurasetai 2nd Season\nNisekoi 2 Temporada\nDungeon Meshi - de mis favoritos\nhttps://www3.animeflv.net/ver/dr-stone-5"}
      />
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-ink-400 tabular-nums mr-auto">{lineCount} líneas</span>
        <Button size="sm" variant="secondary" disabled={!lineCount || doPreview.isPending} onClick={() => doPreview.mutate()}>
          <Eye className="size-3.5" /> Vista previa
        </Button>
        <Button size="sm" variant="primary" disabled={!lineCount || doImport.isPending} onClick={() => doImport.mutate()}>
          <Upload className="size-3.5" /> {doImport.isPending ? "Importando…" : `Importar como ${STATUS_SINGULAR[list === "watching" ? "watching" : list].toLowerCase()}`}
        </Button>
      </div>
      {preview && (
        <div className="rounded-xl border border-ink-700/70 overflow-hidden text-sm">
          <p className="px-3 py-2 bg-ink-850 text-xs text-ink-400">
            Así lo voy a leer ({preview.lines} títulos). Primeras líneas:
          </p>
          <ul className="divide-y divide-ink-800">
            {preview.sample.map((s, i) => (
              <li key={i} className="px-3 py-2 grid sm:grid-cols-2 gap-x-4">
                <span className="truncate text-ink-400">{s.raw}</span>
                <span className="truncate">
                  {s.title}
                  {s.notes && <span className="text-ink-500"> · {s.notes}</span>}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
