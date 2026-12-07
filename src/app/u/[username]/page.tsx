import type { Metadata } from "next";
import { Suspense } from "react";
import { LibraryPage } from "@/features/library/library-page";

type Props = { params: Promise<{ username: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { username } = await params;
  return { title: `@${username}` };
}

async function ProfileLibrary({ params }: Props) {
  const { username } = await params;
  return <LibraryPage username={username.toLowerCase()} />;
}

export default function Page({ params }: Props) {
  return (
    <Suspense fallback={null}>
      <ProfileLibrary params={params} />
    </Suspense>
  );
}
