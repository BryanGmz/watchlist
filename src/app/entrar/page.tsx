import type { Metadata } from "next";
import { Suspense } from "react";
import { AuthPage } from "@/features/auth/auth-page";

export const metadata: Metadata = { title: "Entrar" };

async function AuthFromParams({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const sp = await searchParams;
  return <AuthPage initialMode={sp.modo === "registro" ? "signup" : "signin"} error={sp.error ?? null} />;
}

export default function Page({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  return (
    <Suspense fallback={<AuthPage />}>
      <AuthFromParams searchParams={searchParams} />
    </Suspense>
  );
}
