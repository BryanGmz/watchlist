"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { LockKeyhole } from "lucide-react";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { api } from "@/lib/api-client";
import { errorMessage, keys } from "@/lib/queries";

export function LoginDialog({ open, onOpenChange }: { open: boolean; onOpenChange: (o: boolean) => void }) {
  const [password, setPassword] = useState("");
  const qc = useQueryClient();
  const login = useMutation({
    mutationFn: () => api.login(password),
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: keys.session });
      toast.success("Sesión iniciada");
      setPassword("");
      onOpenChange(false);
    },
    onError: (e) => toast.error(errorMessage(e)),
  });
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title="Entrar para editar" description="Cualquiera puede ver tu lista; solo tú puedes cambiarla.">
      <form
        className="p-5 flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          login.mutate();
        }}
      >
        <div className="relative">
          <LockKeyhole className="size-4 absolute left-3 top-3 text-ink-400" />
          <Input
            type="password"
            autoFocus
            placeholder="Contraseña"
            className="pl-9"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </div>
        <Button variant="primary" disabled={!password || login.isPending}>
          {login.isPending ? "Entrando…" : "Entrar"}
        </Button>
      </form>
    </Dialog>
  );
}
