"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { Copy, Globe, Lock } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { api } from "@/lib/api-client";
import { errorMessage, keys } from "@/lib/queries";
import type { Profile } from "@/shared/domain";

export function SettingsDialog({ open, onOpenChange, profile }: { open: boolean; onOpenChange: (o: boolean) => void; profile: Profile }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Tu perfil" description="Cómo te ven los demás.">
      {open && <SettingsForm profile={profile} onDone={() => onOpenChange(false)} />}
    </Dialog>
  );
}

function SettingsForm({ profile, onDone }: { profile: Profile; onDone: () => void }) {
  const [username, setUsername] = useState(profile.username);
  const [displayName, setDisplayName] = useState(profile.displayName ?? "");
  const [visibility, setVisibility] = useState<"public" | "private">(profile.isPublic ? "public" : "private");
  const qc = useQueryClient();
  const url = typeof window !== "undefined" ? `${window.location.origin}/u/${username}` : `/u/${username}`;

  const save = useMutation({
    mutationFn: () => api.updateMe({ username, displayName: displayName.trim() || null, isPublic: visibility === "public" }),
    onSuccess: () => {
      toast.success("Perfil actualizado");
      qc.invalidateQueries({ queryKey: keys.session });
      qc.invalidateQueries({ queryKey: ["profile"] });
      onDone();
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  return (
    <form
      className="p-5 flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        save.mutate();
      }}
    >
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="text-ink-300">Nombre visible</span>
        <Input value={displayName} maxLength={60} placeholder="Como quieras que aparezca" onChange={(e) => setDisplayName(e.target.value)} />
      </label>
      <label className="flex flex-col gap-1.5 text-sm">
        <span className="text-ink-300">Usuario</span>
        <Input
          value={username}
          pattern="[a-z0-9_]{3,30}"
          required
          onChange={(e) => setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""))}
        />
      </label>
      <div className="flex flex-col gap-2 text-sm">
        <span className="text-ink-300">¿Quién puede ver tu lista?</span>
        <Segmented
          value={visibility}
          onChange={setVisibility}
          options={[
            { value: "public", label: "Cualquiera con el enlace" },
            { value: "private", label: "Solo yo" },
          ]}
        />
        <p className="text-xs text-ink-400 flex items-center gap-1.5">
          {visibility === "public" ? <Globe className="size-3.5" /> : <Lock className="size-3.5" />}
          {visibility === "public" ? "Se ve en modo lectura; nadie más puede editarla." : "Nadie más podrá abrir tu perfil."}
        </p>
      </div>
      {visibility === "public" && (
        <button
          type="button"
          onClick={() => navigator.clipboard.writeText(url).then(() => toast.success("Enlace copiado"))}
          className="flex items-center gap-2 rounded-xl border border-ink-700 bg-ink-850 px-3 py-2 text-xs text-ink-300 hover:text-ink-100 text-left cursor-pointer"
        >
          <Copy className="size-3.5 shrink-0" />
          <span className="truncate">{url}</span>
        </button>
      )}
      <Button variant="primary" className="justify-center" disabled={save.isPending}>
        {save.isPending ? "Guardando…" : "Guardar"}
      </Button>
    </form>
  );
}
