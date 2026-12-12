import { Suspense } from "react";
import { redirect } from "next/navigation";
import { isAdminLoggedIn } from "../../../lib/auth";
import { getTapLogs, getTapVersion, listCards, listStokCodes } from "../../../lib/kv";
import DashboardClient from "./_components/DashboardClient";

export const dynamic = "force-dynamic";

function DashboardSkeleton() {
  return (
    <div className="space-y-5">
      <div className="h-7 w-48 animate-pulse rounded-lg bg-surface" />
      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 lg:gap-4">
        <div className="h-28 animate-pulse rounded-2xl border border-hairline bg-surface" />
        <div className="h-28 animate-pulse rounded-2xl border border-hairline bg-surface" />
        <div className="col-span-2 h-28 animate-pulse rounded-2xl border border-hairline bg-surface md:col-span-1" />
      </div>
      <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
        <div className="hidden h-96 animate-pulse rounded-2xl border border-hairline bg-surface lg:col-span-5 lg:block xl:col-span-4" />
        <div className="space-y-3 rounded-2xl border border-hairline bg-surface p-5 lg:col-span-7 xl:col-span-8">
          <div className="h-5 w-44 animate-pulse rounded bg-elevated/60" />
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-14 animate-pulse rounded-xl border border-hairline bg-elevated/40" />
          ))}
        </div>
      </div>
    </div>
  );
}

async function DashboardContent() {
  if (!(await isAdminLoggedIn())) {
    redirect("/admin/login");
  }

  let hasCoreError = false;
  const [cards, tapLogs, stockCodes, tapVersion] = await Promise.all([
    listCards().catch(() => {
      hasCoreError = true;
      return [];
    }),
    getTapLogs(50).catch(() => {
      hasCoreError = true;
      return [];
    }),
    listStokCodes().catch(() => []),
    getTapVersion().catch(() => null),
  ]);

  return (
    <DashboardClient
      initialCards={cards}
      initialTapLogs={tapLogs}
      initialStockCodes={stockCodes}
      initialTapVersion={tapVersion}
      initialFetchError={
        hasCoreError ? "Gagal memuat pembaruan data dari server. Coba muat ulang." : null
      }
    />
  );
}

export default function AdminDashboardPage() {
  return (
    <Suspense fallback={<DashboardSkeleton />}>
      <DashboardContent />
    </Suspense>
  );
}
