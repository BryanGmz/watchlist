import type { Metadata } from "next";
import { Suspense } from "react";
import { StatsPage } from "@/features/stats/stats-page";

type Props = { params: Promise<{ username: string }> };

export const metadata: Metadata = { title: "Estadísticas" };

async function ProfileStats({ params }: Props) {
  const { username } = await params;
  return <StatsPage username={username.toLowerCase()} />;
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <ProfileStats params={params} />
    </Suspense>
  );
}
