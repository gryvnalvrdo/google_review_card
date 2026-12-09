"use client";

import Link from "next/link";
import { CheckCircle2, Clock, Moon, Star } from "lucide-react";
import { InstagramIcon } from "../../../components/BrandIcons";
import { formatTapDateTime, timeAgo } from "../../../../../lib/format";
import { isInstagramUrl } from "../../../../../lib/redirect";
import type { CardRecord, TapLogEntry } from "../../../../../lib/types";

interface IdleCardsTabProps {
  sleepingPeriod: "today" | "last7" | "last30" | "all";
  sleepingCards: CardRecord[];
  validLogs: TapLogEntry[];
}

export default function IdleCardsTab({
  sleepingPeriod,
  sleepingCards,
  validLogs,
}: IdleCardsTabProps) {
  if (sleepingCards.length === 0) {
    return (
      <div className="rounded-2xl border border-emerald-500/25 bg-surface px-6 py-12 text-center shadow-card">
        <CheckCircle2 className="mx-auto mb-3 h-8 w-8 text-emerald-400" aria-hidden="true" />
        <h3 className="text-sm font-semibold text-emerald-300">
          {sleepingPeriod === "all"
            ? "Semua Kartu Sudah Pernah Di-Tap"
            : sleepingPeriod === "today"
            ? "Semua Kartu Sudah Tap Hari Ini"
            : sleepingPeriod === "last7"
            ? "Semua Kartu Aktif dalam 7 Hari Terakhir"
            : "Semua Kartu Aktif dalam 30 Hari Terakhir"}
        </h3>
        <p className="mt-1 text-xs text-subtle">
          Tidak ada kartu yang pasif pada periode ini.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {sleepingCards.map((card) => {
        const lastTapEntry = validLogs.find((l) => l.code === card.code);
        const isIg = isInstagramUrl(card.googleReviewUrl);
        return (
          <div
            key={card.code}
            className="flex flex-col gap-3 rounded-2xl border border-rose-500/20 bg-surface p-4 shadow-card transition-colors hover:border-rose-500/35 sm:flex-row sm:items-center sm:justify-between"
          >
            <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-rose-500/25 bg-rose-500/10 text-rose-300">
                <Moon className="h-4 w-4" aria-hidden="true" />
              </div>

              <div className="min-w-0 flex-1">
                <div className="truncate text-sm font-medium text-ink">{card.storeName}</div>
                <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs text-subtle">
                  <span className="rounded border border-hairline bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-indigo-300">
                    {card.code}
                  </span>
                  <span
                    className={`inline-flex items-center gap-1 rounded border px-1.5 py-0.5 text-[10px] font-medium ${
                      isIg
                        ? "border-rose-500/25 bg-rose-500/10 text-rose-300"
                        : "border-amber-500/25 bg-amber-500/10 text-amber-300"
                    }`}
                  >
                    {isIg ? (
                      <InstagramIcon className="h-2.5 w-2.5" />
                    ) : (
                      <Star className="h-2.5 w-2.5" aria-hidden="true" />
                    )}
                    <span>{isIg ? "Instagram" : "Google"}</span>
                  </span>
                  {card.createdAt && (
                    <span className="text-[11px] text-muted">
                      Dibuat {timeAgo(card.createdAt)}
                    </span>
                  )}
                  {lastTapEntry ? (
                    <span className="inline-flex items-center gap-1 rounded border border-amber-500/25 bg-amber-500/10 px-2 py-0.5 text-[11px] font-medium text-amber-300">
                      <Clock className="h-3 w-3" aria-hidden="true" />
                      <span>Terakhir: {timeAgo(lastTapEntry.tappedAt)}</span>
                      <span className="hidden text-amber-200/70 sm:inline">
                        ({formatTapDateTime(lastTapEntry.tappedAt)})
                      </span>
                    </span>
                  ) : (
                    <span className="rounded border border-rose-500/25 bg-rose-500/10 px-2 py-0.5 text-[11px] font-medium text-rose-300">
                      Belum pernah di-tap
                    </span>
                  )}
                </div>
              </div>
            </div>

            <div className="flex shrink-0 items-center justify-end gap-2">
              <Link
                href="/admin/cards"
                className="inline-flex min-h-[38px] items-center rounded-xl border border-hairline bg-elevated px-3.5 text-xs font-medium text-ink transition-colors hover:border-strong"
              >
                Kelola
              </Link>
            </div>
          </div>
        );
      })}
    </div>
  );
}
