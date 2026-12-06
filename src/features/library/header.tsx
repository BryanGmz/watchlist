"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { BarChart3, Clapperboard, DownloadCloud, LogIn, LogOut, Plus } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { LoginDialog } from "@/features/auth/login-dialog";
import { api } from "@/lib/api-client";
import { keys, useSession } from "@/lib/queries";

export function Header({ onAdd }: { onAdd?: () => void }) {
  const { data: session } = useSession();
  const [loginOpen, setLoginOpen] = useState(false);
  const qc = useQueryClient();
  const pathname = usePathname();
  const logout = useMutation({
    mutationFn: api.logout,
    onSuccess: () => qc.invalidateQueries({ queryKey: keys.session }),
  });
  const isAdmin = session?.isAdmin ?? false;

  const nav = [
    { href: "/", label: "Biblioteca", icon: Clapperboard },
    { href: "/estadisticas", label: "Estadísticas", icon: BarChart3 },
    ...(isAdmin ? [{ href: "/importar", label: "Importar", icon: DownloadCloud }] : []),
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-ink-800/80 bg-ink-950/75 backdrop-blur-xl">
      <div className="mx-auto max-w-[1600px] px-4 sm:px-6 h-16 flex items-center gap-4">
        <Link href="/" className="flex items-center gap-2.5 shrink-0">
          <span className="grid place-items-center size-8 rounded-xl bg-accent text-ink-950 font-black text-lg leading-none">W</span>
          <span className="font-semibold tracking-tight text-lg hidden sm:block">Watchlist</span>
        </Link>
        <nav className="flex items-center gap-1 overflow-x-auto">
          {nav.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={cn(
                "flex items-center gap-2 rounded-xl px-3 py-2 text-sm transition-colors whitespace-nowrap",
                pathname === n.href ? "bg-ink-800 text-ink-100" : "text-ink-400 hover:text-ink-100",
              )}
            >
              <n.icon className="size-4" />
              <span className="hidden md:inline">{n.label}</span>
            </Link>
          ))}
        </nav>
        <div className="ml-auto flex items-center gap-2">
          {isAdmin && onAdd && (
            <Button variant="primary" onClick={onAdd}>
              <Plus className="size-4" />
              <span className="hidden sm:inline">Agregar</span>
            </Button>
          )}
          {isAdmin ? (
            <Button variant="ghost" size="icon" title="Cerrar sesión" onClick={() => logout.mutate()}>
              <LogOut className="size-4" />
            </Button>
          ) : (
            <Button variant="ghost" size="sm" onClick={() => setLoginOpen(true)}>
              <LogIn className="size-4" />
              Entrar
            </Button>
          )}
        </div>
      </div>
      <LoginDialog open={loginOpen} onOpenChange={setLoginOpen} />
    </header>
  );
}
