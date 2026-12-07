"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { AtSign, KeyRound, Mail, MailCheck } from "lucide-react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Segmented } from "@/components/ui/segmented";
import { api } from "@/lib/api-client";
import { errorMessage, useSession } from "@/lib/queries";

type Mode = "signin" | "signup";

function suggestUsername(email: string) {
  return email
    .split("@")[0]
    .toLowerCase()
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9_]+/g, "_")
    .replace(/^_+|_+$/g, "")
    .slice(0, 24);
}

export function AuthPage({ initialMode = "signin", error }: { initialMode?: Mode; error?: string | null }) {
  const [mode, setMode] = useState<Mode>(initialMode);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [username, setUsername] = useState("");
  const [usernameTouched, setUsernameTouched] = useState(false);
  const [confirmSent, setConfirmSent] = useState(false);
  const { data: session } = useSession();
  const qc = useQueryClient();
  const router = useRouter();

  const done = () => {
    qc.resetQueries();
    router.push("/");
  };

  const submit = useMutation({
    mutationFn: async () => {
      if (mode === "signin") {
        await api.signIn(email, password);
        return { needsConfirmation: false };
      }
      return api.signUp(email, password, username || suggestUsername(email));
    },
    onSuccess: (r) => {
      if (r.needsConfirmation) setConfirmSent(true);
      else {
        toast.success(mode === "signin" ? "¡Hola de nuevo!" : "¡Cuenta creada!");
        done();
      }
    },
    onError: (e) => toast.error(errorMessage(e)),
  });

  const google = useMutation({
    mutationFn: api.google,
    onSuccess: ({ url }) => window.location.assign(url),
    onError: (e) => toast.error(errorMessage(e)),
  });

  if (confirmSent) {
    return (
      <Card>
        <MailCheck className="size-10 text-accent mx-auto" />
        <h1 className="text-2xl font-bold text-center mt-3">Revisa tu correo</h1>
        <p className="text-ink-300 text-sm text-center mt-2">
          Te enviamos un enlace a <b className="text-ink-100">{email}</b>. Ábrelo para activar tu cuenta y vuelve a entrar.
        </p>
        <Button variant="secondary" className="mt-6 w-full justify-center" onClick={() => { setConfirmSent(false); setMode("signin"); }}>
          Ya lo confirmé, entrar
        </Button>
      </Card>
    );
  }

  return (
    <Card>
      <h1 className="text-2xl font-bold tracking-tight">{mode === "signin" ? "Entra a tu lista" : "Crea tu lista"}</h1>
      <p className="text-ink-400 text-sm mt-1">
        {mode === "signin" ? "Tus pendientes, lo que estás viendo y todo lo que ya viste." : "Gratis. Tu lista es tuya y puedes compartirla con un enlace."}
      </p>
      {error && <p className="mt-3 text-sm text-low">No se pudo completar el inicio de sesión. Intenta de nuevo.</p>}

      {session?.googleEnabled && (
        <>
          <Button variant="secondary" className="mt-5 w-full justify-center h-11" disabled={google.isPending} onClick={() => google.mutate()}>
            <GoogleIcon /> {google.isPending ? "Abriendo Google…" : "Continuar con Google"}
          </Button>
          <div className="mt-4 flex items-center gap-3 text-xs text-ink-500">
            <span className="h-px flex-1 bg-ink-700" /> o con tu correo <span className="h-px flex-1 bg-ink-700" />
          </div>
        </>
      )}

      <Segmented
        className="mt-4 w-full [&>button]:flex-1 [&>button]:justify-center"
        value={mode}
        onChange={setMode}
        options={[
          { value: "signin", label: "Entrar" },
          { value: "signup", label: "Crear cuenta" },
        ]}
      />

      <form
        className="mt-4 flex flex-col gap-3"
        onSubmit={(e) => {
          e.preventDefault();
          submit.mutate();
        }}
      >
        <Field icon={Mail}>
          <Input
            type="email"
            required
            autoComplete="email"
            placeholder="Correo"
            className="pl-9"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (!usernameTouched) setUsername(suggestUsername(e.target.value));
            }}
          />
        </Field>
        <Field icon={KeyRound}>
          <Input
            type="password"
            required
            minLength={mode === "signup" ? 6 : undefined}
            autoComplete={mode === "signin" ? "current-password" : "new-password"}
            placeholder={mode === "signup" ? "Contraseña (mínimo 6)" : "Contraseña"}
            className="pl-9"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        {mode === "signup" && (
          <div>
            <Field icon={AtSign}>
              <Input
                required
                pattern="[a-z0-9_]{3,30}"
                placeholder="usuario"
                className="pl-9"
                value={username}
                onChange={(e) => {
                  setUsernameTouched(true);
                  setUsername(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, ""));
                }}
              />
            </Field>
            <p className="text-xs text-ink-500 mt-1.5 pl-1">
              Tu lista pública: /u/{username || "usuario"}
            </p>
          </div>
        )}
        <Button variant="primary" className="justify-center mt-1" disabled={submit.isPending}>
          {submit.isPending ? "Un momento…" : mode === "signin" ? "Entrar" : "Crear cuenta"}
        </Button>
      </form>

      <p className="text-center text-xs text-ink-500 mt-6">
        <Link href="/" className="hover:text-ink-300">← Volver al inicio</Link>
      </p>
    </Card>
  );
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <main className="min-h-dvh grid place-items-center px-4 py-10">
      <div className="w-full max-w-sm rounded-3xl border border-ink-700/70 bg-ink-900/80 backdrop-blur p-7 shadow-2xl">
        <Link href="/" className="flex items-center gap-2 mb-6">
          <span className="grid place-items-center size-8 rounded-xl bg-accent text-ink-950 font-black text-lg leading-none">W</span>
          <span className="font-semibold tracking-tight">Watchlist</span>
        </Link>
        {children}
      </div>
    </main>
  );
}

function Field({ icon: Icon, children }: { icon: typeof Mail; children: React.ReactNode }) {
  return (
    <div className="relative">
      <Icon className="size-4 absolute left-3 top-3 text-ink-400 pointer-events-none" />
      {children}
    </div>
  );
}

function GoogleIcon() {
  return (
    <svg viewBox="0 0 24 24" className="size-4" aria-hidden>
      <path fill="#4285F4" d="M21.6 12.23c0-.68-.06-1.36-.18-2.02H12v3.83h5.39a4.6 4.6 0 0 1-2 3.02v2.5h3.23c1.9-1.75 2.98-4.32 2.98-7.33z" />
      <path fill="#34A853" d="M12 22c2.7 0 4.96-.9 6.62-2.43l-3.23-2.5c-.9.6-2.04.95-3.39.95-2.6 0-4.81-1.76-5.6-4.12H3.07v2.58A10 10 0 0 0 12 22z" />
      <path fill="#FBBC05" d="M6.4 13.9a6 6 0 0 1 0-3.8V7.52H3.07a10 10 0 0 0 0 8.96L6.4 13.9z" />
      <path fill="#EA4335" d="M12 5.98c1.47 0 2.79.5 3.83 1.5l2.86-2.87A9.6 9.6 0 0 0 12 2a10 10 0 0 0-8.93 5.52L6.4 10.1C7.19 7.74 9.4 5.98 12 5.98z" />
    </svg>
  );
}
