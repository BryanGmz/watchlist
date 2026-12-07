"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { DropdownMenu } from "radix-ui";
import { BarChart3, Clapperboard, DownloadCloud, Globe, LogIn, LogOut, Plus, Settings } from "lucide-react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { cn } from "@/components/ui/cn";
import { SettingsDialog } from "@/features/auth/settings-dialog";
import { api } from "@/lib/api-client";
import { useSession } from "@/lib/queries";

export function Header({ onAdd }: { onAdd?: () => void }) {
  const { data: session } = useSession();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const qc = useQueryClient();
  const router = useRouter();
  const pathname = usePathname();
  const logout = useMutation({
    mutationFn: api.logout,
    onSuccess: () => {
      qc.resetQueries();
      router.push("/");
    },
  });
  const profile = session?.profile ?? null;

  const nav = profile
    ? [
        { href: "/", label: "Mi lista", icon: Clapperboard },
        { href: "/estadisticas", label: "Estadísticas", icon: BarChart3 },
        { href: "/importar", label: "Importar", icon: DownloadCloud },
      ]
    : [];

  const item = "flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm text-ink-200 outline-none data-[highlighted]:bg-ink-800 cursor-pointer";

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
          {profile && onAdd && (
            <Button variant="primary" onClick={onAdd}>
              <Plus className="size-4" />
              <span className="hidden sm:inline">Agregar</span>
            </Button>
          )}
          {profile ? (
            <DropdownMenu.Root>
              <DropdownMenu.Trigger asChild>
                <button
                  className="grid place-items-center size-9 overflow-hidden rounded-full bg-ink-700 text-sm font-bold uppercase text-ink-100 ring-1 ring-ink-600 hover:ring-accent cursor-pointer"
                  aria-label="Tu cuenta"
                >
                  {session?.user?.avatarUrl ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={session.user.avatarUrl} alt="" referrerPolicy="no-referrer" className="size-9 rounded-full object-cover" />
                  ) : (
                    (profile.displayName || profile.username).slice(0, 1)
                  )}
                </button>
              </DropdownMenu.Trigger>
              <DropdownMenu.Portal>
                <DropdownMenu.Content
                  align="end"
                  sideOffset={8}
                  className="z-50 min-w-56 rounded-2xl border border-ink-700 bg-ink-900/95 backdrop-blur-xl p-1.5 shadow-2xl"
                >
                  <div className="px-2.5 py-2">
                    <p className="text-sm font-semibold">{profile.displayName || profile.username}</p>
                    <p className="text-xs text-ink-400">@{profile.username}</p>
                  </div>
                  <DropdownMenu.Separator className="my-1 h-px bg-ink-800" />
                  {profile.isPublic && (
                    <DropdownMenu.Item className={item} onSelect={() => router.push(`/u/${profile.username}`)}>
                      <Globe className="size-4" /> Ver mi perfil público
                    </DropdownMenu.Item>
                  )}
                  <DropdownMenu.Item className={item} onSelect={() => setSettingsOpen(true)}>
                    <Settings className="size-4" /> Ajustes del perfil
                  </DropdownMenu.Item>
                  <DropdownMenu.Item className={item} onSelect={() => logout.mutate()}>
                    <LogOut className="size-4" /> Cerrar sesión
                  </DropdownMenu.Item>
                </DropdownMenu.Content>
              </DropdownMenu.Portal>
            </DropdownMenu.Root>
          ) : session ? (
            <Link href="/entrar">
              <Button variant="secondary" size="sm">
                <LogIn className="size-4" /> Entrar
              </Button>
            </Link>
          ) : null}
        </div>
      </div>
      {profile && <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} profile={profile} />}
    </header>
  );
}
