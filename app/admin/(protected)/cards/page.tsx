import { Suspense } from "react";
import { redirect } from "next/navigation";
import { isAdminLoggedIn } from "../../../../lib/auth";
import { listCards, getTapVersion } from "../../../../lib/kv";
import CardsClient from "./_components/CardsClient";

export const dynamic = "force-dynamic";

function CardsSkeleton() {
  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between gap-3">
        <div className="h-7 w-44 animate-pulse rounded-lg bg-surface" />
        <div className="h-9 w-24 animate-pulse rounded-xl bg-surface" />
      </div>
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-2xl border border-hairline bg-surface" />
        ))}
      </div>
      <div className="space-y-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 animate-pulse rounded-2xl border border-hairline bg-surface" />
        ))}
      </div>
    </div>
  );
}

async function CardsContent() {
  if (!(await isAdminLoggedIn())) {
    redirect("/admin/login");
  }

  let hasFetchError = false;
  const [cards, version] = await Promise.all([
    listCards().catch(() => {
      hasFetchError = true;
      return [];
    }),
    getTapVersion().catch(() => null),
  ]);

  return (
    <CardsClient
      initialCards={cards}
      initialVersion={version}
      initialFetchError={hasFetchError ? "Gagal memuat daftar kartu. Coba muat ulang." : null}
    />
  );
}

export default function CardsPage() {
  return (
    <Suspense fallback={<CardsSkeleton />}>
      <CardsContent />
    </Suspense>
  );
}
