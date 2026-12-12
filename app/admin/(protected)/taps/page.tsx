import { Suspense } from "react";
import { redirect } from "next/navigation";
import { isAdminLoggedIn } from "../../../../lib/auth";
import { getTapLogs, getTapVersion, listCards, TAP_LOG_LIMIT } from "../../../../lib/kv";
import TapsClient from "./_components/TapsClient";

export const dynamic = "force-dynamic";

function TapsSkeleton() {
  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-hairline bg-surface p-4 shadow-card sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <div className="h-7 w-48 animate-pulse rounded-lg bg-elevated/60" />
          <div className="h-9 w-9 animate-pulse rounded-xl bg-elevated/60 sm:w-28" />
        </div>
        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl border border-hairline bg-canvas/55" />
          ))}
        </div>
      </div>
      <div className="h-12 animate-pulse rounded-2xl border border-hairline bg-surface" />
      <div className="space-y-3">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-20 animate-pulse rounded-xl border border-hairline bg-surface" />
        ))}
      </div>
    </div>
  );
}

async function TapsContent() {
  if (!(await isAdminLoggedIn())) {
    redirect("/admin/login");
  }

  let hasFetchError = false;
  const [logs, cards, version] = await Promise.all([
    getTapLogs(TAP_LOG_LIMIT).catch(() => {
      hasFetchError = true;
      return [];
    }),
    listCards().catch(() => {
      hasFetchError = true;
      return [];
    }),
    getTapVersion().catch(() => null),
  ]);

  return (
    <TapsClient
      initialLogs={logs}
      initialCards={cards}
      initialVersion={version}
      initialMaxLogCap={TAP_LOG_LIMIT}
      initialFetchError={
        hasFetchError ? "Gagal memuat data analitik. Periksa koneksi atau coba sinkronkan ulang." : null
      }
    />
  );
}

export default function TapsPage() {
  return (
    <Suspense fallback={<TapsSkeleton />}>
      <TapsContent />
    </Suspense>
  );
}
