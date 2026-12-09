"use client";

import { useMemo, useState } from "react";
import { Calendar, ChevronDown, ChevronUp, Clock, Star, Trophy } from "lucide-react";
import { InstagramIcon } from "../../../components/BrandIcons";
import CustomSelect from "../../../components/CustomSelect";
import { formatFullDateTime, formatTapDateTime, timeAgo } from "../../../../../lib/format";
import type { TapLogEntry } from "../../../../../lib/types";
import type { MonthGroup } from "../_lib/analytics";

interface LeaderboardTabProps {
  selectedMonthKey: string;
  thisMonthKey: string;
  onSelectMonth: (key: string) => void;
  monthsByYear: {
    year: string;
    months: MonthGroup[];
  }[];
  selectedMonthGroup: MonthGroup | null;
  tapsByStoreMonth: Map<string, TapLogEntry[]>;
  search: string;
}

export default function LeaderboardTab({
  selectedMonthKey,
  thisMonthKey,
  onSelectMonth,
  monthsByYear,
  selectedMonthGroup,
  tapsByStoreMonth,
  search,
}: LeaderboardTabProps) {
  const [expandedStore, setExpandedStore] = useState<string | null>(null);

  const monthSelectGroups = useMemo(
    () =>
      monthsByYear.map(({ year, months }) => ({
        label: `Arsip ${year}`,
        options: months.map((m) => ({
          value: m.monthKey,
          label: m.label,
          tag: m.monthKey === thisMonthKey ? "Aktif" : undefined,
          meta: `${m.total.toLocaleString("id-ID")} tap`,
        })),
      })),
    [monthsByYear, thisMonthKey]
  );

  if (!selectedMonthGroup && monthsByYear.length === 0) {
    return (
      <div className="rounded-2xl border border-hairline bg-surface px-6 py-12 text-center shadow-card">
        <Trophy className="mx-auto mb-3 h-8 w-8 text-muted" aria-hidden="true" />
        <p className="text-sm font-semibold text-ink">Belum Ada Data Leaderboard</p>
        <p className="mt-1 text-xs text-subtle">
          {search
            ? `Tidak ada toko yang cocok dengan pencarian "${search}".`
            : "Tap kartu NFC atau scan QR pada kartu aktif untuk mulai merekam peringkat."}
        </p>
      </div>
    );
  }

  const mg = selectedMonthGroup;
  const maxCount = mg ? Math.max(...mg.byStore.map((s) => s.count), 1) : 1;
  const isCurrent = selectedMonthKey === thisMonthKey;
  const isAllTime = selectedMonthKey === "all";
  const activeStoreCount = mg ? mg.byStore.filter((s) => s.count > 0).length : 0;

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center">
        <div className="grid flex-1 grid-cols-2 gap-1.5 rounded-2xl border border-hairline bg-surface p-1.5 shadow-card">
          <button
            type="button"
            onClick={() => {
              onSelectMonth(thisMonthKey);
              setExpandedStore(null);
            }}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors ${
              isCurrent
                ? "bg-elevated text-ink shadow-card ring-1 ring-white/10"
                : "text-subtle hover:text-ink"
            }`}
          >
            <Calendar
              className={`h-3.5 w-3.5 shrink-0 ${isCurrent ? "text-indigo-400" : "text-muted"}`}
              aria-hidden="true"
            />
            <span>Bulan Ini</span>
          </button>

          <button
            type="button"
            onClick={() => {
              onSelectMonth("all");
              setExpandedStore(null);
            }}
            className={`inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-3 text-xs font-semibold transition-colors ${
              isAllTime
                ? "bg-elevated text-ink shadow-card ring-1 ring-white/10"
                : "text-subtle hover:text-ink"
            }`}
          >
            <Clock
              className={`h-3.5 w-3.5 shrink-0 ${isAllTime ? "text-indigo-400" : "text-muted"}`}
              aria-hidden="true"
            />
            <span>Semua Waktu</span>
          </button>
        </div>

        <CustomSelect
          value={isAllTime ? "" : selectedMonthKey}
          onChange={(val) => {
            onSelectMonth(val);
            setExpandedStore(null);
          }}
          groups={monthSelectGroups}
          placeholder="Pilih Arsip Bulan"
          ariaLabel="Pilih periode bulan leaderboard"
          icon={<Calendar className="h-3.5 w-3.5 text-indigo-400" />}
          align="right"
          size="lg"
          className="w-full shrink-0 sm:w-[270px]"
          menuClassName="sm:w-[300px]"
        />
      </div>

      {mg ? (
        <div className="overflow-hidden rounded-2xl border border-hairline bg-surface shadow-card">
          <div className="flex items-center justify-between gap-3 border-b border-hairline bg-elevated/35 px-4 py-4 sm:px-5">
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <h3 className="text-sm font-semibold text-ink sm:text-base">Rekap {mg.label}</h3>
                <span
                  className={`inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[10px] font-medium ${
                    isAllTime
                      ? "border-indigo-500/30 bg-indigo-500/10 text-indigo-300"
                      : isCurrent
                      ? "border-emerald-500/30 bg-emerald-500/10 text-emerald-300"
                      : "border-hairline bg-elevated text-subtle"
                  }`}
                >
                  {isCurrent && (
                    <span className="h-1.5 w-1.5 rounded-full bg-emerald-400" aria-hidden="true" />
                  )}
                  <span>
                    {isAllTime ? "Semua waktu" : isCurrent ? "Bulan berjalan" : "Arsip"}
                  </span>
                </span>
              </div>
              <p className="mt-1 text-xs tabular-nums text-subtle">
                {activeStoreCount} kartu aktif, {mg.total.toLocaleString("id-ID")} total tap
              </p>
            </div>

            <div className="shrink-0 text-right">
              <div
                className={`text-2xl font-semibold leading-none tracking-tight tabular-nums sm:text-[28px] ${
                  isCurrent ? "text-emerald-300" : "text-ink"
                }`}
              >
                {mg.total.toLocaleString("id-ID")}
              </div>
              <div className="mt-1 text-[10px] font-medium uppercase tracking-wider text-muted">
                Total Tap
              </div>
            </div>
          </div>

          {mg.total === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-subtle">
              Belum ada aktivitas tap pada periode {mg.label}.
            </div>
          ) : (
            <div className="divide-y divide-hairline">
              {mg.byStore
                .filter((s) => s.count > 0)
                .map((s, idx) => {
                  const storeKey = `${mg.monthKey}::${s.key}`;
                  const isOpen = expandedStore === storeKey;
                  const storeTaps = tapsByStoreMonth.get(storeKey) ?? [];
                  const pct = Math.round((s.count / maxCount) * 100);
                  const delta = s.lastMonthCount > 0 ? s.count - s.lastMonthCount : null;
                  const isIg = s.targetType === "instagram";

                  return (
                    <div
                      key={s.key}
                      className="px-4 py-4 transition-colors hover:bg-white/[0.02] sm:px-5"
                    >
                      <div className="flex items-start justify-between gap-3 sm:items-center">
                        <div className="flex min-w-0 flex-1 items-start gap-3 sm:items-center">
                          <span
                            className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl border font-mono text-xs font-semibold tabular-nums ${
                              idx === 0
                                ? "border-emerald-500/35 bg-emerald-500/15 text-emerald-300"
                                : idx === 1
                                ? "border-sky-400/25 bg-sky-400/10 text-sky-300"
                                : idx === 2
                                ? "border-indigo-400/25 bg-indigo-400/10 text-indigo-300"
                                : "border-hairline bg-elevated text-subtle"
                            }`}
                          >
                            {idx + 1}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="truncate text-sm font-medium text-ink">
                              {s.storeName}
                            </div>
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[11px] text-muted">
                              <span className="rounded border border-hairline bg-elevated px-1.5 py-0.5 font-mono text-[11px] text-indigo-300">
                                {s.code}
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
                              {delta !== null && (
                                <span
                                  className={`font-medium tabular-nums ${
                                    delta >= 0 ? "text-emerald-400" : "text-rose-400"
                                  }`}
                                >
                                  {delta >= 0 ? `+${delta}` : delta} vs bln lalu
                                </span>
                              )}
                            </div>
                          </div>
                        </div>

                        <div className="shrink-0 text-right tabular-nums">
                          <div
                            className={`text-base font-semibold sm:text-lg ${
                              idx === 0 ? "text-emerald-300" : "text-ink"
                            }`}
                          >
                            {s.count.toLocaleString("id-ID")}
                          </div>
                          <div className="text-[10px] uppercase tracking-wider text-muted">
                            tap
                          </div>
                        </div>
                      </div>

                      <div className="mt-3 flex items-center gap-3">
                        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                          <div
                            className={`h-full rounded-full transition-[width] duration-300 ${
                              idx === 0 ? "bg-emerald-500/85" : "bg-indigo-500/75"
                            }`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                        <button
                          type="button"
                          onClick={() => setExpandedStore(isOpen ? null : storeKey)}
                          aria-expanded={isOpen}
                          className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-lg border border-hairline bg-elevated px-2.5 text-[11px] font-medium text-subtle transition-colors hover:border-strong hover:text-ink"
                        >
                          <span>{isOpen ? "Tutup" : `Detail (${s.count})`}</span>
                          {isOpen ? (
                            <ChevronUp className="h-3.5 w-3.5 text-indigo-300" aria-hidden="true" />
                          ) : (
                            <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>

                      {isOpen && (
                        <div className="mt-3 max-h-60 space-y-1 overflow-y-auto rounded-xl border border-hairline bg-canvas/70 p-2.5">
                          {storeTaps.map((t, ti) => (
                            <div
                              key={`${t.tappedAt}-${ti}`}
                              className="flex items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-xs odd:bg-white/[0.02]"
                            >
                              <div className="flex min-w-0 items-center gap-2">
                                <span className="w-7 shrink-0 font-mono text-[11px] text-muted">
                                  #{ti + 1}
                                </span>
                                <span
                                  className="truncate tabular-nums text-ink"
                                  title={formatFullDateTime(t.tappedAt)}
                                >
                                  {formatTapDateTime(t.tappedAt)}
                                </span>
                              </div>
                              <span className="shrink-0 font-mono text-[11px] tabular-nums text-emerald-300">
                                {timeAgo(t.tappedAt)}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  );
                })}
            </div>
          )}
        </div>
      ) : (
        <div className="rounded-2xl border border-hairline bg-surface px-6 py-12 text-center text-xs text-subtle shadow-card">
          Tidak ada data aktivitas tap untuk bulan yang dipilih.
        </div>
      )}
    </div>
  );
}
