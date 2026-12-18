"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import {
  AlertTriangle,
  ArrowUp,
  BarChart3,
  Calendar,
  Info,
  ListOrdered,
  Moon,
  RefreshCw,
  Search,
  Trophy,
  X,
} from "lucide-react";
import { formatDateIndo, formatDateShortIndo, toDateInputValue } from "../../../../../lib/format";
import { getPublicGoogleReviewUrl, getTargetType } from "../../../../../lib/redirect";
import type { CardRecord, TapLogEntry } from "../../../../../lib/types";
import TapFeedTab from "./TapFeedTab";

const TrendsTab = dynamic(() => import("./TrendsTab"), { ssr: false });
const LeaderboardTab = dynamic(() => import("./LeaderboardTab"), { ssr: false });
const IdleCardsTab = dynamic(() => import("./IdleCardsTab"), { ssr: false });
import {
  CafeSummary,
  formatMonthLabel,
  getMonthKey,
  matchesDate,
  matchesPlatformQuery,
  MonthGroup,
} from "../_lib/analytics";

interface TapsClientProps {
  initialLogs?: TapLogEntry[];
  initialCards?: CardRecord[];
  initialVersion?: string | null;
  initialMaxLogCap?: number;
  initialFetchError?: string | null;
}

export default function TapsClient({
  initialLogs,
  initialCards,
  initialVersion = null,
  initialMaxLogCap = 25000,
  initialFetchError = null,
}: TapsClientProps) {
  const hasInitialData = initialLogs !== undefined && initialCards !== undefined;
  const [mounted, setMounted] = useState(false);
  const [logs, setLogs] = useState<TapLogEntry[]>(initialLogs ?? []);
  const [cards, setCards] = useState<CardRecord[]>(initialCards ?? []);
  const [loading, setLoading] = useState(!hasInitialData);
  const [isUpdating, setIsUpdating] = useState(false);
  const [search, setSearch] = useState("");
  const [isDesktop, setIsDesktop] = useState(true);
  const [activeTab, setActiveTab] = useState<"tren" | "harian" | "bulanan" | "tidur">("harian");
  const [dailyMode, setDailyMode] = useState<"today" | "last7" | "last30" | "all" | "custom">(
    "today"
  );
  const [customDate, setCustomDate] = useState("");
  const [selectedMonth, setSelectedMonth] = useState("");
  const [tapDisplayLimit, setTapDisplayLimit] = useState(10);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [todayKey, setTodayKey] = useState(() => toDateInputValue(new Date()));
  const [fetchError, setFetchError] = useState<string | null>(initialFetchError);
  const [maxLogCap, setMaxLogCap] = useState(initialMaxLogCap);
  const isFetchingRef = useRef(false);
  const lastVersionRef = useRef<string | null>(initialVersion);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const mq = window.matchMedia("(min-width: 768px)");
    const syncDesktop = (matches: boolean) => {
      setIsDesktop(matches);
      if (!matches) {
        setActiveTab((prev) => (prev === "tren" ? "harian" : prev));
      }
    };
    syncDesktop(mq.matches);

    const onChange = (e: MediaQueryListEvent) => syncDesktop(e.matches);
    mq.addEventListener("change", onChange);

    const params = new URLSearchParams(window.location.search);
    const urlSearch = params.get("search") || params.get("store") || params.get("q");
    const urlPeriod = params.get("period");

    if (urlSearch) {
      setSearch(urlSearch);
      setActiveTab("harian");
      setDailyMode("all");
    } else if (
      urlPeriod === "all" ||
      urlPeriod === "today" ||
      urlPeriod === "last7" ||
      urlPeriod === "last30"
    ) {
      setDailyMode(urlPeriod);
      setActiveTab("harian");
    }

    return () => mq.removeEventListener("change", onChange);
  }, []);

  const fetchData = useCallback(async (isBackground = false, forceFull = false) => {
    if (isFetchingRef.current) return;
    isFetchingRef.current = true;
    if (!isBackground) setLoading(true);
    else setIsUpdating(true);

    try {
      const ts = Date.now();
      const rand = Math.random().toString(36).slice(2, 7);
      const useSinceVersion = isBackground && !forceFull && Boolean(lastVersionRef.current);
      let tapRes: Response;
      let cardRes: Response;
      let tapData: {
        unchanged?: boolean;
        version?: string;
        maxLogCap?: number;
        logs?: TapLogEntry[];
        cards?: CardRecord[];
      };

      if (useSinceVersion) {
        const sinceQuery = `&sinceVersion=${encodeURIComponent(lastVersionRef.current!)}`;
        tapRes = await fetch(
          `/api/admin/taps?limit=25000&includeCards=1${sinceQuery}&_t=${ts}&_r=${rand}`,
          { cache: "no-store" }
        );
        if (tapRes.status === 401) {
          window.location.replace("/admin/login");
          return;
        }
        if (!tapRes.ok) {
          setFetchError("Gagal memuat data analitik. Periksa koneksi atau coba sinkronkan ulang.");
          return;
        }
        tapData = await tapRes.json();
        if (typeof tapData.maxLogCap === "number") {
          setMaxLogCap(tapData.maxLogCap);
        }
        if (tapData.unchanged === true) {
          setFetchError(null);
          return;
        }
        if (Array.isArray(tapData.cards)) {
          lastVersionRef.current = tapData.version ?? null;
          const incoming: TapLogEntry[] = (tapData.logs ?? []).sort(
            (a: TapLogEntry, b: TapLogEntry) =>
              new Date(b.tappedAt).getTime() - new Date(a.tappedAt).getTime()
          );
          setLogs(incoming);
          setCards(tapData.cards);
          try {
            const nowIso = new Date().toISOString();
            localStorage.setItem("admin_taps_last_seen", nowIso);
            localStorage.setItem("admin_dashboard_last_visited", nowIso);
          } catch {}
          setFetchError(null);
          return;
        }
        cardRes = await fetch(`/api/admin/codes?_t=${ts}&_r=${rand}`, { cache: "no-store" });
      } else {
        [tapRes, cardRes] = await Promise.all([
          fetch(`/api/admin/taps?limit=25000&_t=${ts}&_r=${rand}`, { cache: "no-store" }),
          fetch(`/api/admin/codes?_t=${ts}&_r=${rand}`, { cache: "no-store" }),
        ]);
        if (tapRes.status === 401 || cardRes.status === 401) {
          window.location.replace("/admin/login");
          return;
        }
        if (!tapRes.ok) {
          setFetchError("Gagal memuat data analitik. Periksa koneksi atau coba sinkronkan ulang.");
          return;
        }
        tapData = await tapRes.json();
        if (typeof tapData.maxLogCap === "number") {
          setMaxLogCap(tapData.maxLogCap);
        }
      }

      if (cardRes.status === 401) {
        window.location.replace("/admin/login");
        return;
      }
      if (!cardRes.ok) {
        setFetchError("Gagal memuat daftar kartu. Coba sinkronkan ulang.");
        return;
      }

      lastVersionRef.current = tapData.version ?? null;
      const incoming: TapLogEntry[] = (tapData.logs ?? []).sort(
        (a: TapLogEntry, b: TapLogEntry) =>
          new Date(b.tappedAt).getTime() - new Date(a.tappedAt).getTime()
      );
      setLogs(incoming);
      try {
        const nowIso = new Date().toISOString();
        localStorage.setItem("admin_taps_last_seen", nowIso);
        localStorage.setItem("admin_dashboard_last_visited", nowIso);
      } catch {}

      const cardData = await cardRes.json();
      setCards(cardData.cards ?? []);
      setFetchError(null);
    } catch {
      setFetchError("Koneksi ke server terputus. Coba sinkronkan ulang.");
    } finally {
      isFetchingRef.current = false;
      setLoading(false);
      setIsUpdating(false);
    }
  }, []);

  useEffect(() => {
    setMounted(true);
    if (hasInitialData) {
      try {
        const nowIso = new Date().toISOString();
        localStorage.setItem("admin_taps_last_seen", nowIso);
        localStorage.setItem("admin_dashboard_last_visited", nowIso);
      } catch {}
    } else {
      fetchData(false);
    }

    const handleSync = () => fetchData(true);
    const handleVisibility = () => {
      if (document.visibilityState === "visible") handleSync();
    };

    window.addEventListener("focus", handleSync);
    document.addEventListener("visibilitychange", handleVisibility);

    const interval = setInterval(() => {
      if (document.visibilityState === "visible") fetchData(true);
    }, 15000);
    const clockInterval = setInterval(() => {
      if (document.visibilityState === "visible") {
        const nextToday = toDateInputValue(new Date());
        setTodayKey((prev) => (prev === nextToday ? prev : nextToday));
      }
    }, 30000);

    return () => {
      clearInterval(interval);
      clearInterval(clockInterval);
      window.removeEventListener("focus", handleSync);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [hasInitialData, fetchData]);

  useEffect(() => {
    const onScroll = () => setShowScrollTop(window.scrollY > 320);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const activeCardMap = useMemo(() => new Map(cards.map((c) => [c.code, c.storeName])), [cards]);
  const activeCodesSet = useMemo(() => new Set(cards.map((c) => c.code)), [cards]);
  const cardTypeMap = useMemo(
    () =>
      new Map<string, "google" | "instagram">(
        cards.map((c) => [c.code, getTargetType(c.googleReviewUrl)])
      ),
    [cards]
  );
  const cardUrlMap = useMemo(
    () =>
      new Map(
        cards.map((c) => [c.code, getPublicGoogleReviewUrl(c.googleReviewUrl || "", c.storeName)])
      ),
    [cards]
  );

  const validLogs = useMemo(() => {
    const raw =
      cards.length === 0
        ? logs
        : logs
            .filter((l) => activeCodesSet.has(l.code))
            .map((l) => ({
              ...l,
              storeName: activeCardMap.get(l.code) || l.storeName,
            }));

    return [...raw].sort(
      (a, b) => new Date(b.tappedAt).getTime() - new Date(a.tappedAt).getTime()
    );
  }, [logs, cards, activeCodesSet, activeCardMap]);

  const storeFilteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return validLogs;
    return validLogs.filter(
      (l) =>
        l.storeName.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q) ||
        matchesPlatformQuery(cardTypeMap.get(l.code) ?? "google", q)
    );
  }, [validLogs, search, cardTypeMap]);

  const todayCount = useMemo(() => {
    return storeFilteredLogs.filter((l) => toDateInputValue(new Date(l.tappedAt)) === todayKey).length;
  }, [storeFilteredLogs, todayKey]);

  const thisWeekCount = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 6);
    cutoff.setHours(0, 0, 0, 0);
    return storeFilteredLogs.filter((l) => new Date(l.tappedAt) >= cutoff).length;
  }, [storeFilteredLogs, todayKey]);

  const thisMonthCount = useMemo(() => {
    const cutoff = new Date();
    cutoff.setDate(cutoff.getDate() - 29);
    cutoff.setHours(0, 0, 0, 0);
    return storeFilteredLogs.filter((l) => new Date(l.tappedAt) >= cutoff).length;
  }, [storeFilteredLogs, todayKey]);

  const hariianPeriods = useMemo(() => {
    const now = new Date();
    const cutoff7 = new Date(now);
    cutoff7.setDate(now.getDate() - 6);
    cutoff7.setHours(0, 0, 0, 0);
    const cutoff30 = new Date(now);
    cutoff30.setDate(now.getDate() - 29);
    cutoff30.setHours(0, 0, 0, 0);

    const today: TapLogEntry[] = [];
    const last7: TapLogEntry[] = [];
    const last30: TapLogEntry[] = [];

    for (const entry of storeFilteredLogs) {
      const d = new Date(entry.tappedAt);
      if (toDateInputValue(d) === todayKey) today.push(entry);
      if (d >= cutoff7) last7.push(entry);
      if (d >= cutoff30) last30.push(entry);
    }

    return { today, last7, last30 };
  }, [storeFilteredLogs, todayKey]);

  const customDateEntries = useMemo(() => {
    if (!customDate) return [];
    return storeFilteredLogs.filter((l) => matchesDate(l.tappedAt, customDate));
  }, [storeFilteredLogs, customDate]);

  const activePeriodInfo = useMemo(() => {
    if (customDate) {
      return {
        title: "Riwayat Tap Spesifik",
        subtitle: formatDateIndo(customDate),
        entries: customDateEntries,
        emptyMsg: `Tidak ada aktivitas tap kartu pada tanggal ${formatDateIndo(customDate)}.`,
      };
    }
    if (dailyMode === "today") {
      return {
        title: "Tap Masuk Hari Ini",
        subtitle: formatDateIndo(new Date()),
        entries: hariianPeriods.today,
        emptyMsg: "Belum ada pelanggan yang men-tap kartu hari ini.",
      };
    }
    if (dailyMode === "last7") {
      return {
        title: "Riwayat 7 Hari Terakhir",
        subtitle: "Akumulasi aktivitas 7 hari ke belakang",
        entries: hariianPeriods.last7,
        emptyMsg: "Belum ada aktivitas tap dalam 7 hari terakhir.",
      };
    }
    if (dailyMode === "last30") {
      return {
        title: "Riwayat 30 Hari Terakhir",
        subtitle: "Akumulasi aktivitas 30 hari ke belakang",
        entries: hariianPeriods.last30,
        emptyMsg: "Belum ada aktivitas tap dalam 30 hari terakhir.",
      };
    }
    return {
      title: "Semua Riwayat Tap",
      subtitle: "Seluruh aktivitas tap dari semua waktu",
      entries: storeFilteredLogs,
      emptyMsg: "Belum ada aktivitas tap yang tercatat.",
    };
  }, [dailyMode, customDate, customDateEntries, hariianPeriods, storeFilteredLogs]);

  const cafeBreakdownList = useMemo((): CafeSummary[] => {
    const countsMap = new Map<
      string,
      { storeName: string; code: string; targetType: "google" | "instagram"; count: number }
    >();

    cards.forEach((c) => {
      countsMap.set(c.code, {
        storeName: c.storeName || `Kartu ${c.code}`,
        code: c.code,
        targetType: cardTypeMap.get(c.code) ?? "google",
        count: 0,
      });
    });

    activePeriodInfo.entries.forEach((l) => {
      const resolved =
        (l.storeName && l.storeName.trim()) ||
        activeCardMap.get(l.code) ||
        (l.code ? `Kartu ${l.code}` : "Toko Tanpa Nama");
      const key = l.code || resolved;
      const cur = countsMap.get(key) || {
        storeName: resolved,
        code: l.code,
        targetType: cardTypeMap.get(l.code) ?? "google",
        count: 0,
      };
      countsMap.set(key, {
        ...cur,
        count: cur.count + 1,
      });
    });

    const total = activePeriodInfo.entries.length;
    return Array.from(countsMap.entries())
      .map(([key, info]) => ({
        key,
        storeName: info.storeName,
        code: info.code,
        targetType: info.targetType,
        count: info.count,
        pct: total > 0 ? Math.round((info.count / total) * 100) : 0,
      }))
      .sort(
        (a, b) =>
          b.count - a.count || a.storeName.localeCompare(b.storeName) || a.code.localeCompare(b.code)
      );
  }, [activePeriodInfo.entries, cards, activeCardMap, cardTypeMap]);

  const thisMonthKey = useMemo(() => todayKey.slice(0, 7), [todayKey]);
  const lastMonthKey = useMemo(() => {
    const [y, m] = todayKey.split("-").map(Number);
    const d = new Date(y, m - 2, 1);
    return getMonthKey(d.toISOString());
  }, [todayKey]);

  const monthlyGroups = useMemo((): MonthGroup[] => {
    const map = new Map<
      string,
      Map<
        string,
        { storeName: string; code: string; targetType: "google" | "instagram"; count: number }
      >
    >();
    for (const entry of validLogs) {
      const mk = getMonthKey(entry.tappedAt);
      if (!map.has(mk)) map.set(mk, new Map());
      const sm = map.get(mk)!;
      const cardKey = entry.code || entry.storeName;
      const resolvedName =
        (entry.code ? activeCardMap.get(entry.code) : undefined) ||
        entry.storeName ||
        (entry.code ? `Kartu ${entry.code}` : "Toko Tanpa Nama");
      const cur = sm.get(cardKey) || {
        storeName: resolvedName,
        code: entry.code,
        targetType: cardTypeMap.get(entry.code) ?? "google",
        count: 0,
      };
      sm.set(cardKey, {
        ...cur,
        storeName: resolvedName,
        count: cur.count + 1,
      });
    }
    const lastMap =
      map.get(lastMonthKey) ??
      new Map<
        string,
        { storeName: string; code: string; targetType: "google" | "instagram"; count: number }
      >();
    return Array.from(map.entries())
      .sort((a, b) => b[0].localeCompare(a[0]))
      .map(([monthKey, sm]) => {
        const byStore = Array.from(sm.entries())
          .map(([key, info]) => ({
            key,
            storeName: info.storeName,
            code: info.code,
            targetType: info.targetType,
            count: info.count,
            lastMonthCount: monthKey === thisMonthKey ? (lastMap.get(key)?.count ?? 0) : 0,
          }))
          .sort(
            (a, b) =>
              b.count - a.count ||
              a.storeName.localeCompare(b.storeName) ||
              a.code.localeCompare(b.code)
          );
        return {
          monthKey,
          label: formatMonthLabel(monthKey),
          total: byStore.reduce((s, x) => s + x.count, 0),
          byStore,
        };
      });
  }, [validLogs, lastMonthKey, thisMonthKey, activeCardMap, cardTypeMap]);

  const tapsByStoreMonth = useMemo(() => {
    const map = new Map<string, TapLogEntry[]>();
    for (const entry of validLogs) {
      const mk = getMonthKey(entry.tappedAt);
      const cardKey = entry.code || entry.storeName;
      const key = `${mk}::${cardKey}`;
      if (!map.has(key)) map.set(key, []);
      map.get(key)!.push(entry);

      const allKey = `all::${cardKey}`;
      if (!map.has(allKey)) map.set(allKey, []);
      map.get(allKey)!.push(entry);
    }
    map.forEach((arr) =>
      arr.sort((a, b) => new Date(b.tappedAt).getTime() - new Date(a.tappedAt).getTime())
    );
    return map;
  }, [validLogs]);

  const allTimeGroup = useMemo((): MonthGroup => {
    const map = new Map<
      string,
      { storeName: string; code: string; targetType: "google" | "instagram"; count: number }
    >();
    for (const entry of validLogs) {
      const cardKey = entry.code || entry.storeName;
      const resolvedName =
        (entry.code ? activeCardMap.get(entry.code) : undefined) ||
        entry.storeName ||
        (entry.code ? `Kartu ${entry.code}` : "Toko Tanpa Nama");
      const cur = map.get(cardKey) || {
        storeName: resolvedName,
        code: entry.code,
        targetType: cardTypeMap.get(entry.code) ?? "google",
        count: 0,
      };
      map.set(cardKey, {
        ...cur,
        storeName: resolvedName,
        count: cur.count + 1,
      });
    }
    const byStore = Array.from(map.entries())
      .map(([key, info]) => ({
        key,
        storeName: info.storeName,
        code: info.code,
        targetType: info.targetType,
        count: info.count,
        lastMonthCount: 0,
      }))
      .sort(
        (a, b) =>
          b.count - a.count || a.storeName.localeCompare(b.storeName) || a.code.localeCompare(b.code)
      );
    return {
      monthKey: "all",
      label: "Semua Waktu",
      total: byStore.reduce((s, x) => s + x.count, 0),
      byStore,
    };
  }, [validLogs, activeCardMap, cardTypeMap]);

  const monthsByYear = useMemo(() => {
    const yearMap = new Map<string, MonthGroup[]>();
    for (const mg of monthlyGroups) {
      const year = mg.monthKey.split("-")[0];
      if (!yearMap.has(year)) yearMap.set(year, []);
      yearMap.get(year)!.push(mg);
    }
    const curYear = thisMonthKey.split("-")[0];
    if (!yearMap.has(curYear)) yearMap.set(curYear, []);
    if (!monthlyGroups.some((mg) => mg.monthKey === thisMonthKey)) {
      yearMap.get(curYear)!.unshift({
        monthKey: thisMonthKey,
        label: formatMonthLabel(thisMonthKey),
        total: 0,
        byStore: [],
      });
    }
    return Array.from(yearMap.keys())
      .sort((a, b) => b.localeCompare(a))
      .map((year) => ({
        year,
        months: yearMap.get(year)!.sort((a, b) => b.monthKey.localeCompare(a.monthKey)),
      }));
  }, [monthlyGroups, thisMonthKey]);

  const selectedMonthKey = selectedMonth || thisMonthKey;
  const selectedMonthGroup = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (selectedMonthKey === "all") {
      const matching = allTimeGroup.byStore.filter(
        (s) =>
          !q ||
          s.storeName.toLowerCase().includes(q) ||
          s.code.toLowerCase().includes(q) ||
          matchesPlatformQuery(s.targetType, q)
      );
      return {
        ...allTimeGroup,
        byStore: matching,
        total: matching.reduce((s, x) => s + x.count, 0),
      };
    }
    const found = monthlyGroups.find((mg) => mg.monthKey === selectedMonthKey);
    if (!found) {
      if (selectedMonthKey === thisMonthKey) {
        return {
          monthKey: thisMonthKey,
          label: formatMonthLabel(thisMonthKey),
          total: 0,
          byStore: [],
        };
      }
      return null;
    }
    const matching = found.byStore.filter(
      (s) =>
        !q ||
        s.storeName.toLowerCase().includes(q) ||
        s.code.toLowerCase().includes(q) ||
        matchesPlatformQuery(s.targetType, q)
    );
    return {
      ...found,
      byStore: matching,
      total: matching.reduce((s, x) => s + x.count, 0),
    };
  }, [selectedMonthKey, allTimeGroup, monthlyGroups, search, thisMonthKey]);

  const earliestAssignedDate = useMemo(() => {
    const timestamps: number[] = [];
    cards.forEach((c) => {
      if (c.createdAt) {
        const t = new Date(c.createdAt).getTime();
        if (!Number.isNaN(t)) timestamps.push(t);
      }
    });
    storeFilteredLogs.forEach((l) => {
      const t = new Date(l.tappedAt).getTime();
      if (!Number.isNaN(t)) timestamps.push(t);
    });
    if (timestamps.length === 0) return null;
    const minTs = Math.min(...timestamps);
    return new Date(Math.min(minTs, Date.now()));
  }, [cards, storeFilteredLogs]);

  const sleepingPeriod: "today" | "last7" | "last30" | "all" =
    dailyMode === "all"
      ? "all"
      : dailyMode === "last30"
      ? "last30"
      : dailyMode === "last7"
      ? "last7"
      : "today";

  const sleepingCards = useMemo(() => {
    const q = search.trim().toLowerCase();
    const matchesCardSearch = (c: CardRecord) =>
      !q ||
      c.storeName.toLowerCase().includes(q) ||
      c.code.toLowerCase().includes(q) ||
      matchesPlatformQuery(getTargetType(c.googleReviewUrl), q);

    if (sleepingPeriod === "all") {
      const everTapped = new Set(validLogs.map((l) => l.code));
      return cards
        .filter(
          (c) =>
            !everTapped.has(c.code) &&
            (c.tapCount ?? 0) === 0 &&
            matchesCardSearch(c)
        )
        .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    const now = new Date();
    const cutoff = new Date(now);
    if (sleepingPeriod === "today") cutoff.setHours(0, 0, 0, 0);
    else if (sleepingPeriod === "last7") {
      cutoff.setDate(now.getDate() - 6);
      cutoff.setHours(0, 0, 0, 0);
    } else {
      cutoff.setDate(now.getDate() - 29);
      cutoff.setHours(0, 0, 0, 0);
    }

    const activeInPeriod = new Set(
      validLogs.filter((l) => new Date(l.tappedAt) >= cutoff).map((l) => l.code)
    );

    return cards
      .filter((c) => !activeInPeriod.has(c.code) && matchesCardSearch(c))
      .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  }, [cards, validLogs, sleepingPeriod, search, todayKey]);

  const showData = !loading;

  return (
    <div className="space-y-5">
      <div className="rounded-2xl border border-hairline bg-surface p-4 shadow-card sm:p-5">
        <div className="mb-4 flex items-center justify-between gap-2">
          <h1 className="truncate text-lg font-semibold tracking-tight text-ink sm:text-xl">
            Riwayat &amp; Analitik Tap
          </h1>
          <button
            type="button"
            onClick={() => fetchData(true, true)}
            disabled={isUpdating}
            aria-label="Sinkronkan"
            title="Sinkronkan"
            className="inline-flex h-11 w-11 shrink-0 items-center justify-center gap-1.5 rounded-xl border border-hairline bg-elevated text-xs font-medium text-ink shadow-card transition-colors hover:border-strong disabled:opacity-50 sm:h-9 sm:w-auto sm:px-3.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isUpdating ? "animate-spin" : ""}`} aria-hidden="true" />
            <span className="hidden sm:inline">Sinkronkan</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4">
          {(
            [
              { id: "today", label: "Hari Ini", val: todayCount, accent: "text-emerald-300" },
              { id: "last7", label: "7 Hari", val: thisWeekCount, accent: "text-sky-300" },
              { id: "last30", label: "30 Hari", val: thisMonthCount, accent: "text-indigo-300" },
              { id: "all", label: "Semua Tap", val: storeFilteredLogs.length, accent: "text-ink" },
            ] as const
          ).map((chip) => {
            const isActive =
              (activeTab === "harian" || activeTab === "tidur") &&
              dailyMode === chip.id &&
              !customDate;
            return (
              <button
                key={chip.id}
                type="button"
                onClick={() => {
                  setDailyMode(chip.id);
                  setCustomDate("");
                  setTapDisplayLimit(10);
                  if (activeTab !== "tidur") setActiveTab("harian");
                }}
                className={`rounded-xl border p-3.5 text-left transition-colors ${
                  isActive
                    ? "border-indigo-500/50 bg-indigo-500/[0.11] ring-1 ring-indigo-500/20"
                    : "border-hairline bg-canvas/55 hover:border-strong"
                }`}
              >
                <div className="text-[11px] font-medium uppercase tracking-wider text-subtle">
                  {chip.label}
                </div>
                <div
                  suppressHydrationWarning
                  className={`mt-1.5 text-xl font-semibold tabular-nums sm:text-2xl ${chip.accent}`}
                >
                  {showData ? chip.val.toLocaleString("id-ID") : "..."}
                </div>
              </button>
            );
          })}
        </div>
      </div>

      <div className="grid grid-cols-3 gap-1.5 rounded-2xl border border-hairline bg-surface p-1.5 shadow-card md:grid-cols-4">
        {(
          [
            { id: "tren", label: "Tren & Jam", mobileLabel: "Tren & Jam", Icon: BarChart3, desktopOnly: true },
            { id: "harian", label: "Riwayat Tap", mobileLabel: "Riwayat", Icon: ListOrdered, desktopOnly: false },
            { id: "bulanan", label: "Leaderboard", mobileLabel: "Peringkat", Icon: Trophy, desktopOnly: false },
            { id: "tidur", label: "Belum Ada Tap", mobileLabel: "Pasif", Icon: Moon, count: sleepingCards.length, desktopOnly: false },
          ] as const
        ).map((tab) => {
          const isActive = activeTab === tab.id;
          const Icon = tab.Icon;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`${
                tab.desktopOnly ? "hidden md:inline-flex" : "inline-flex"
              } min-h-[40px] items-center justify-center gap-1.5 rounded-xl px-2 text-xs font-semibold transition-colors sm:px-3 ${
                isActive
                  ? tab.id === "tidur"
                    ? "bg-rose-500/15 text-rose-200 shadow-card ring-1 ring-rose-500/35"
                    : "bg-elevated text-ink shadow-card ring-1 ring-white/10"
                  : "text-subtle hover:text-ink"
              }`}
            >
              <Icon
                aria-hidden="true"
                className={`h-3.5 w-3.5 shrink-0 ${
                  isActive
                    ? tab.id === "tidur"
                      ? "text-rose-300"
                      : "text-indigo-400"
                    : "text-muted"
                }`}
              />
              <span className="truncate sm:hidden">{tab.mobileLabel}</span>
              <span className="hidden truncate sm:inline">{tab.label}</span>
              {"count" in tab && showData && tab.count > 0 && (
                <span className="rounded-full bg-rose-500/20 px-1.5 py-0.5 text-[10px] tabular-nums text-rose-200">
                  {tab.count}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {fetchError && (
        <div
          role="alert"
          className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 shadow-card"
        >
          <span className="inline-flex items-center gap-2">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-300" aria-hidden="true" />
            <span>{fetchError}</span>
          </span>
          <button
            type="button"
            onClick={() => fetchData(true, true)}
            className="rounded-lg border border-rose-500/30 bg-elevated px-3 py-1.5 font-semibold text-ink transition-colors hover:border-strong"
          >
            Coba Lagi
          </button>
        </div>
      )}

      {!fetchError && logs.length >= maxLogCap && (
        <div className="flex items-start gap-2.5 rounded-xl border border-hairline bg-surface px-4 py-3 text-xs text-subtle shadow-card">
          <Info className="mt-0.5 h-4 w-4 shrink-0 text-indigo-400" aria-hidden="true" />
          <span>
            Riwayat detail menyimpan {maxLogCap.toLocaleString("id-ID")} tap terbaru; total tap seumur hidup per kartu tetap tercatat utuh di Daftar Kartu.
          </span>
        </div>
      )}

      <div className="flex items-center gap-2">
        <div className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari toko atau kode..."
            className="h-[42px] w-full rounded-xl border border-hairline bg-surface pl-9 pr-8 text-sm text-ink shadow-card outline-none transition-colors placeholder:text-muted focus:border-indigo-500/70"
          />
          {search && (
            <button
              type="button"
              aria-label="Hapus pencarian"
              onClick={() => setSearch("")}
              className="absolute right-1.5 top-1/2 flex h-9 w-9 -translate-y-1/2 items-center justify-center rounded-lg text-muted hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          )}
        </div>

        {activeTab === "harian" && (
          <div className="flex shrink-0 items-center">
            <div
              className={`relative inline-flex h-[44px] items-center gap-1.5 overflow-hidden rounded-xl border px-3 text-xs font-semibold shadow-card transition-colors focus-within:border-indigo-500/70 focus-within:ring-2 focus-within:ring-indigo-500/20 ${
                customDate
                  ? "border-indigo-500/60 bg-indigo-500/15 text-indigo-200"
                  : "border-hairline bg-surface text-ink hover:border-strong"
              }`}
            >
              <Calendar className="h-3.5 w-3.5 shrink-0 text-indigo-400" aria-hidden="true" />
              {customDate ? (
                <span>{formatDateShortIndo(customDate)}</span>
              ) : (
                <>
                  <span className="sm:hidden">Tanggal</span>
                  <span className="hidden sm:inline">Pilih Tanggal</span>
                </>
              )}
              <input
                type="date"
                aria-label="Pilih tanggal riwayat tap"
                value={customDate}
                min={mounted && earliestAssignedDate ? toDateInputValue(earliestAssignedDate) : undefined}
                max={mounted ? todayKey : undefined}
                onChange={(e) => {
                  setCustomDate(e.target.value);
                  if (e.target.value) {
                    setDailyMode("custom");
                    setTapDisplayLimit(10);
                  }
                }}
                className="absolute inset-0 h-full w-full cursor-pointer opacity-0"
              />
            </div>
            {customDate && (
              <button
                type="button"
                aria-label="Hapus filter tanggal"
                onClick={() => {
                  setCustomDate("");
                  setDailyMode("today");
                }}
                className="ml-1.5 inline-flex h-[44px] w-[44px] items-center justify-center rounded-xl border border-hairline bg-surface text-subtle shadow-card transition-colors hover:border-strong hover:text-ink"
                title="Hapus filter tanggal"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            )}
          </div>
        )}
      </div>

      {!showData ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-20 animate-pulse rounded-xl border border-hairline bg-surface" />
          ))}
        </div>
      ) : activeTab === "tren" && isDesktop ? (
        <div className="hidden md:block">
          <TrendsTab
            storeFilteredLogs={storeFilteredLogs}
            activeCardMap={activeCardMap}
            cardTypeMap={cardTypeMap}
            earliestAssignedDate={earliestAssignedDate}
            monthsByYear={monthsByYear}
            thisMonthKey={thisMonthKey}
          />
        </div>
      ) : activeTab === "harian" || (activeTab === "tren" && !isDesktop) ? (
        <TapFeedTab
          dailyMode={dailyMode}
          customDate={customDate}
          search={search}
          onClearSearch={() => {
            setSearch("");
            setTapDisplayLimit(10);
          }}
          onShowAllPeriod={() => {
            setDailyMode("all");
            setCustomDate("");
            setTapDisplayLimit(10);
          }}
          onOpenSleepingTab={() => setActiveTab("tidur")}
          activePeriodInfo={activePeriodInfo}
          filteredTotalCount={storeFilteredLogs.length}
          tapDisplayLimit={tapDisplayLimit}
          onSetTapDisplayLimit={setTapDisplayLimit}
          activeCardMap={activeCardMap}
          cardUrlMap={cardUrlMap}
          cafeBreakdownList={cafeBreakdownList}
          cards={cards}
          sleepingCardsCount={sleepingCards.length}
        />
      ) : activeTab === "bulanan" ? (
        <LeaderboardTab
          selectedMonthKey={selectedMonthKey}
          thisMonthKey={thisMonthKey}
          onSelectMonth={setSelectedMonth}
          monthsByYear={monthsByYear}
          selectedMonthGroup={selectedMonthGroup}
          tapsByStoreMonth={tapsByStoreMonth}
          search={search}
        />
      ) : (
        <IdleCardsTab
          sleepingPeriod={sleepingPeriod}
          sleepingCards={sleepingCards}
          validLogs={validLogs}
        />
      )}

      {showScrollTop && (
        <button
          type="button"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          className="fixed bottom-[calc(5.25rem+env(safe-area-inset-bottom))] right-4 z-40 flex h-11 w-11 items-center justify-center rounded-full border border-hairline bg-elevated text-ink shadow-xl transition-colors hover:border-white/25 md:bottom-6"
          aria-label="Kembali ke atas"
        >
          <ArrowUp className="h-4 w-4" />
        </button>
      )}
    </div>
  );
}
