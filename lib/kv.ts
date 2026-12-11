import crypto from "crypto";
import { createClient } from "@vercel/kv";

export type TapLogEntry = {
  code: string;
  storeName: string;
  tappedAt: string;
};

async function retryOrThrow<T>(
  fn: () => Promise<T>,
  maxAttempts = 3,
  delayMs = 250
): Promise<T> {
  let lastErr: unknown;
  for (let i = 0; i < maxAttempts; i++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      if (i < maxAttempts - 1) {
        await new Promise((r) => setTimeout(r, delayMs * (i + 1)));
      }
    }
  }
  throw lastErr;
}

export type CardRecord = {
  code: string;
  storeName: string;
  googleReviewUrl: string;
  createdAt: string;
  updatedAt: string;
  price?: number;
  cost?: number;
};

const KEY_PREFIX = "card:";
const TAP_PREFIX = "tap:";
const TAP_RESET_PREFIX = "tap_reset:";
const TAP_VERSION_KEY = "tap:_version";
const TAP_DEDUP_PREFIX = "tap_dedup:";
const TAP_DEDUP_SECONDS = 15;
const INDEX_KEY = "card:_index";
const STOK_INDEX = "stok:_index";
const STOK_TIMED = "stok:_timed";
const TAP_LOG_KEY = "tap_log";
const TAP_LOG_MAX = 25000;
const RAW_CHUNK_SIZE = 5000;
export const TAP_LOG_LIMIT = TAP_LOG_MAX;
const RESERVED_CARD_CODES = new Set(["_index", "_version", "_timed"]);

export function isReservedCardCode(code: string): boolean {
  return RESERVED_CARD_CODES.has((code || "").trim().toLowerCase());
}

const kvUrl = process.env.KV_REST_API_URL || process.env.KV_REST_API_URL_KV_REST_API_URL;
const kvToken = process.env.KV_REST_API_TOKEN || process.env.KV_REST_API_URL_KV_REST_API_TOKEN;

const memoryStore = new Map<string, CardRecord>();
const tapStore = new Map<string, number>();
const tapResetStore = new Map<string, number>();
const tapDedupStore = new Map<string, number>();
const stokStore = new Map<string, number>();
const tapLogStore: TapLogEntry[] = [];
let memoryTapVersion = 1;

const hasKv = Boolean(kvUrl && kvToken);
const vercelKv = hasKv ? createClient({ url: kvUrl!, token: kvToken! }) : null;
const rawVercelKv = hasKv
  ? createClient({ url: kvUrl!, token: kvToken!, automaticDeserialization: false })
  : null;

if (!hasKv && memoryStore.size === 0) {
  const sampleStores = [
    { code: "KPK01", name: "Kopi Kenangan Senopati" },
    { code: "JJR02", name: "Janji Jiwa Roastery Tebet" },
    { code: "FRC03", name: "Fore Coffee Cikini" },
    { code: "KTK04", name: "Kopi Tuku Cipete" },
    { code: "TNM05", name: "Tanamera Coffee Thamrin" },
    { code: "ANM06", name: "Anomali Coffee Kemang" },
  ];

  for (const s of sampleStores) {
    memoryStore.set(s.code, {
      code: s.code,
      storeName: s.name,
      googleReviewUrl: "https://g.page/r/sample/review",
      createdAt: new Date(Date.now() - 60 * 86400000).toISOString(),
      updatedAt: new Date().toISOString(),
      price: 150000,
      cost: 25000,
    });
  }

  const now = Date.now();
  ["stk7a2", "stk9b4", "stk3m8", "stk5p1", "stk8r6"].forEach((code) => stokStore.set(code, now));

  for (let dayOffset = 55; dayOffset >= 0; dayOffset--) {
    const dayDate = new Date(now - dayOffset * 86400000);
    const dayOfWeek = dayDate.getDay();
    const baseTaps = dayOfWeek === 0 || dayOfWeek === 6 ? 6 : 3;
    const numTaps = Math.max(1, Math.round(baseTaps + ((dayOffset % 3) - 1)));

    for (let t = 0; t < numTaps; t++) {
      const storeIdx = Math.floor(Math.pow(Math.random(), 1.6) * sampleStores.length);
      const store = sampleStores[Math.min(storeIdx, sampleStores.length - 1)];

      const hourRand = Math.random();
      let hour = 19;
      if (hourRand < 0.25) hour = 12 + Math.floor(Math.random() * 3);
      else if (hourRand < 0.7) hour = 18 + Math.floor(Math.random() * 4);
      else hour = 9 + Math.floor(Math.random() * 12);

      const tapTime = new Date(dayDate);
      tapTime.setHours(hour, Math.floor(Math.random() * 60), Math.floor(Math.random() * 60));

      tapLogStore.push({
        code: store.code,
        storeName: store.name,
        tappedAt: tapTime.toISOString(),
      });
      tapStore.set(store.code, (tapStore.get(store.code) || 0) + 1);
    }
  }
}

const lastKnownCards = new Map<string, CardRecord>();

function parseTapEntry(item: unknown): TapLogEntry | null {
  if (!item) return null;
  if (typeof item === "string") {
    try {
      const parsed = JSON.parse(item) as TapLogEntry;
      return parsed && typeof parsed.code === "string" ? parsed : null;
    } catch {
      return null;
    }
  }
  const obj = item as TapLogEntry;
  return obj && typeof obj.code === "string" ? obj : null;
}

async function readRawTapLogChunks(maxItems: number): Promise<string[]> {
  if (!rawVercelKv) return [];
  const target = Math.min(maxItems, TAP_LOG_MAX);
  const all: string[] = [];
  for (let offset = 0; offset < target; offset += RAW_CHUNK_SIZE) {
    const end = Math.min(offset + RAW_CHUNK_SIZE - 1, target - 1);
    const chunk = await rawVercelKv.lrange<string>(TAP_LOG_KEY, offset, end);
    if (!chunk || chunk.length === 0) break;
    for (const item of chunk) {
      all.push(typeof item === "string" ? item : JSON.stringify(item));
    }
    const expected = end - offset + 1;
    if (chunk.length < expected) break;
  }
  return all;
}

export async function getCard(code: string): Promise<CardRecord | null> {
  const normalized = (code || "").trim();
  if (!normalized) return null;

  if (hasKv && vercelKv) {
    try {
      const data = await retryOrThrow(() =>
        vercelKv!.get<CardRecord>(KEY_PREFIX + normalized)
      );
      if (data) {
        lastKnownCards.set(normalized, data);
        return data;
      }
      lastKnownCards.delete(normalized);
      return null;
    } catch (err) {
      const fallback = lastKnownCards.get(normalized);
      if (fallback) {
        console.warn("KV fetch error, using last known card for code=" + normalized, err);
        return fallback;
      }
      throw err;
    }
  }

  return memoryStore.get(normalized) ?? null;
}

export async function setCard(record: CardRecord): Promise<void> {
  lastKnownCards.set(record.code, record);

  if (hasKv && vercelKv) {
    await retryOrThrow(async () => {
      const pipe = vercelKv!.pipeline();
      pipe.set(KEY_PREFIX + record.code, record);
      pipe.sadd(INDEX_KEY, record.code);
      pipe.incr(TAP_VERSION_KEY);
      await pipe.exec();
    });
    return;
  }
  memoryTapVersion += 1;
  memoryStore.set(record.code, record);
}

export async function getTapVersion(): Promise<string> {
  if (hasKv && vercelKv) {
    const v = await vercelKv.get<number | string>(TAP_VERSION_KEY).catch(() => null);
    return v !== null && v !== undefined ? String(v) : "0";
  }
  return String(memoryTapVersion);
}

export async function shouldDedupeTap(code: string, clientIp: string): Promise<boolean> {
  if (!clientIp || clientIp === "unknown") return false;
  const ipHash = crypto.createHash("sha256").update(clientIp).digest("hex").slice(0, 16);
  const dedupKey = `${TAP_DEDUP_PREFIX}${code}:${ipHash}`;

  if (hasKv && vercelKv) {
    try {
      const res = await vercelKv.set(dedupKey, "1", { nx: true, ex: TAP_DEDUP_SECONDS });
      return res === null;
    } catch {
      return false;
    }
  }

  const now = Date.now();
  if (tapDedupStore.size > 500) {
    for (const [k, exp] of tapDedupStore.entries()) {
      if (exp <= now) tapDedupStore.delete(k);
    }
  }
  const existing = tapDedupStore.get(dedupKey);
  if (existing && existing > now) return true;
  tapDedupStore.set(dedupKey, now + TAP_DEDUP_SECONDS * 1000);
  return false;
}

export async function recordTap(entry: TapLogEntry): Promise<void> {
  if (hasKv && vercelKv) {
    await retryOrThrow(async () => {
      const pipe = vercelKv!.pipeline();
      pipe.incr(TAP_PREFIX + entry.code);
      pipe.lpush(TAP_LOG_KEY, JSON.stringify(entry));
      pipe.ltrim(TAP_LOG_KEY, 0, TAP_LOG_MAX - 1);
      pipe.incr(TAP_VERSION_KEY);
      await pipe.exec();
    }, 3, 250);
    return;
  }

  memoryTapVersion += 1;
  tapStore.set(entry.code, (tapStore.get(entry.code) ?? 0) + 1);
  tapLogStore.unshift(entry);
  if (tapLogStore.length > TAP_LOG_MAX) {
    tapLogStore.splice(TAP_LOG_MAX);
  }
}

export async function resetCardTaps(code: string): Promise<void> {
  const resetTs = Date.now();
  if (hasKv && vercelKv && rawVercelKv) {
    await retryOrThrow(async () => {
      const pipe = vercelKv!.pipeline();
      pipe.del(TAP_PREFIX + code);
      pipe.set(TAP_RESET_PREFIX + code, resetTs);
      pipe.incr(TAP_VERSION_KEY);
      await pipe.exec();
    });

    try {
      const rawItems = await readRawTapLogChunks(TAP_LOG_MAX);
      if (rawItems.length > 0) {
        const toRemoveSet = new Set<string>();
        for (const rawItem of rawItems) {
          const parsed = parseTapEntry(rawItem);
          if (!parsed || parsed.code !== code) continue;
          const ts = new Date(parsed.tappedAt).getTime();
          if (Number.isNaN(ts) || ts <= resetTs) {
            toRemoveSet.add(rawItem);
          }
        }
        const toRemove = Array.from(toRemoveSet);
        const BATCH = 200;
        for (let i = 0; i < toRemove.length; i += BATCH) {
          const slice = toRemove.slice(i, i + BATCH);
          const pipe = rawVercelKv.pipeline();
          for (const item of slice) {
            pipe.lrem(TAP_LOG_KEY, 0, item);
          }
          await pipe.exec();
        }
      }
    } catch (e) {
      console.error("Gagal membersihkan entri tap_log lama untuk kode", code, e);
    }
    return;
  }

  memoryTapVersion += 1;
  tapStore.delete(code);
  tapResetStore.set(code, resetTs);
  for (let i = tapLogStore.length - 1; i >= 0; i--) {
    if (tapLogStore[i].code === code) {
      tapLogStore.splice(i, 1);
    }
  }
}

export async function deleteCard(code: string): Promise<void> {
  lastKnownCards.delete(code);
  await resetCardTaps(code);
  if (hasKv && vercelKv) {
    await retryOrThrow(async () => {
      const pipe = vercelKv!.pipeline();
      pipe.del(KEY_PREFIX + code);
      pipe.del(TAP_RESET_PREFIX + code);
      pipe.srem(INDEX_KEY, code);
      pipe.incr(TAP_VERSION_KEY);
      await pipe.exec();
    });
    return;
  }
  memoryTapVersion += 1;
  memoryStore.delete(code);
  tapResetStore.delete(code);
}

export async function incrementTapCount(code: string): Promise<void> {
  if (hasKv && vercelKv) {
    await retryOrThrow(async () => {
      const pipe = vercelKv!.pipeline();
      pipe.incr(TAP_PREFIX + code);
      pipe.incr(TAP_VERSION_KEY);
      await pipe.exec();
    });
    return;
  }
  memoryTapVersion += 1;
  tapStore.set(code, (tapStore.get(code) ?? 0) + 1);
}

export async function addTapLog(entry: TapLogEntry): Promise<void> {
  if (hasKv && vercelKv) {
    await retryOrThrow(async () => {
      const pipe = vercelKv!.pipeline();
      pipe.lpush(TAP_LOG_KEY, JSON.stringify(entry));
      pipe.ltrim(TAP_LOG_KEY, 0, TAP_LOG_MAX - 1);
      pipe.incr(TAP_VERSION_KEY);
      await pipe.exec();
    });
    return;
  }
  memoryTapVersion += 1;
  tapLogStore.unshift(entry);
  if (tapLogStore.length > TAP_LOG_MAX) tapLogStore.splice(TAP_LOG_MAX);
}

export async function listCards(): Promise<(CardRecord & { tapCount: number })[]> {
  if (hasKv && vercelKv) {
    const codes = await vercelKv.smembers<string[]>(INDEX_KEY);
    if (!codes || codes.length === 0) return [];

    const cardKeys = codes.map((c) => KEY_PREFIX + c);
    const tapKeys = codes.map((c) => TAP_PREFIX + c);

    const [rawRecords, rawTaps] = await Promise.all([
      vercelKv
        .mget<CardRecord[]>(...cardKeys)
        .catch(() => Promise.all(codes.map((c) => getCard(c)))),
      vercelKv
        .mget<number[]>(...tapKeys)
        .catch(() =>
          Promise.all(
            codes.map((c) => vercelKv!.get<number>(TAP_PREFIX + c).then((v) => v ?? 0))
          )
        ),
    ]);

    const records = (rawRecords as (CardRecord | null)[]) ?? [];
    const taps = ((rawTaps as (number | null)[]) ?? []).map((v) =>
      typeof v === "number" ? v : 0
    );

    for (const r of records) {
      if (r && r.code) {
        lastKnownCards.set(r.code, r);
      }
    }

    return records
      .map((r, i) => {
        if (!r) return null;
        return {
          ...r,
          tapCount: taps[i] ?? 0,
        };
      })
      .filter((r): r is CardRecord & { tapCount: number } => r !== null);
  }

  return Array.from(memoryStore.values()).map((r) => ({
    ...r,
    tapCount: tapStore.get(r.code) ?? 0,
  }));
}

async function syncLegacyKvStok(): Promise<void> {
  if (!hasKv || !vercelKv) return;

  const legacyMembers = await vercelKv.smembers<string[]>(STOK_INDEX).catch(() => []);
  if (legacyMembers && legacyMembers.length > 0) {
    const existingTimed = await vercelKv.zrange<string[]>(STOK_TIMED, 0, -1).catch(() => []);
    const timedSet = new Set(existingTimed ?? []);
    const now = Date.now();
    const toMigrate = legacyMembers
      .filter((code) => !timedSet.has(code))
      .map((code) => ({ score: now, member: code }));
    if (toMigrate.length > 0) {
      const CHUNK = 100;
      for (let i = 0; i < toMigrate.length; i += CHUNK) {
        const slice = toMigrate.slice(i, i + CHUNK);
        await vercelKv.zadd(STOK_TIMED, slice[0], ...slice.slice(1));
      }
    }
    await vercelKv.del(STOK_INDEX).catch(() => {});
  }
}

export async function addStokCodes(codes: string[]): Promise<void> {
  if (codes.length === 0) return;
  const now = Date.now();
  if (hasKv && vercelKv) {
    await syncLegacyKvStok();
    const entries = codes.map((code) => ({ score: now, member: code }));
    const CHUNK = 100;
    for (let i = 0; i < entries.length; i += CHUNK) {
      const slice = entries.slice(i, i + CHUNK);
      await vercelKv.zadd(STOK_TIMED, slice[0], ...slice.slice(1));
    }
    return;
  }
  codes.forEach((c) => stokStore.set(c, now));
}

export async function removeStokCode(code: string): Promise<void> {
  if (hasKv && vercelKv) {
    await Promise.all([
      vercelKv.zrem(STOK_TIMED, code),
      vercelKv.srem(STOK_INDEX, code),
    ]);
    return;
  }
  stokStore.delete(code);
}

export async function listStokCodes(): Promise<string[]> {
  if (hasKv && vercelKv) {
    await syncLegacyKvStok();
    const members = await vercelKv.zrange<string[]>(STOK_TIMED, 0, -1);
    return members ?? [];
  }
  return Array.from(stokStore.keys());
}

export async function clearStok(): Promise<void> {
  if (hasKv && vercelKv) {
    await Promise.all([vercelKv.del(STOK_TIMED), vercelKv.del(STOK_INDEX)]);
    return;
  }
  stokStore.clear();
}

export async function getStokCount(): Promise<number> {
  if (hasKv && vercelKv) {
    await syncLegacyKvStok();
    const n = await vercelKv.zcard(STOK_TIMED);
    return n ?? 0;
  }
  return stokStore.size;
}

export async function getTapLogs(limit = 50): Promise<TapLogEntry[]> {
  if (hasKv && vercelKv && rawVercelKv) {
    const activeCodesList = await vercelKv.smembers<string[]>(INDEX_KEY);
    if (!activeCodesList || activeCodesList.length === 0) return [];

    const activeCodes = new Set(activeCodesList);
    const resetKeys = activeCodesList.map((c) => TAP_RESET_PREFIX + c);
    const resetRaw = await vercelKv
      .mget<(number | string | null)[]>(...resetKeys)
      .catch(() => []);

    const resetMap = new Map<string, number>();
    if (Array.isArray(resetRaw)) {
      activeCodesList.forEach((code, idx) => {
        const val = Number(resetRaw[idx]);
        if (Number.isFinite(val) && val > 0) {
          resetMap.set(code, val);
        }
      });
    }

    const filterValidEntries = (items: unknown[]) => {
      const validLogs: TapLogEntry[] = [];
      for (const item of items) {
        const entry = parseTapEntry(item);
        if (!entry || !activeCodes.has(entry.code)) continue;
        const cutoff = resetMap.get(entry.code);
        if (cutoff) {
          const ts = new Date(entry.tappedAt).getTime();
          if (Number.isFinite(ts) && ts <= cutoff) continue;
        }
        validLogs.push(entry);
      }
      return validLogs;
    };

    let validLogs: TapLogEntry[];
    if (limit <= 200) {
      const initialCount = Math.max(limit * 4, 500);
      const quickSlice = await rawVercelKv.lrange<string>(TAP_LOG_KEY, 0, initialCount - 1);
      if (!quickSlice || quickSlice.length === 0) return [];
      validLogs = filterValidEntries(quickSlice);
      if (validLogs.length < limit && quickSlice.length >= initialCount) {
        const allRaw = await readRawTapLogChunks(TAP_LOG_MAX);
        validLogs = filterValidEntries(allRaw);
      }
    } else {
      const maxRead = limit >= TAP_LOG_MAX ? TAP_LOG_MAX : Math.min(limit + 500, TAP_LOG_MAX);
      const rawItems = await readRawTapLogChunks(maxRead);
      if (rawItems.length === 0) return [];
      validLogs = filterValidEntries(rawItems);
    }

    validLogs.sort((a, b) => new Date(b.tappedAt).getTime() - new Date(a.tappedAt).getTime());
    return validLogs.slice(0, limit);
  }

  const activeCodes = new Set(memoryStore.keys());
  const valid = tapLogStore
    .filter((e) => {
      if (!activeCodes.has(e.code)) return false;
      const cutoff = tapResetStore.get(e.code);
      if (cutoff) {
        const ts = new Date(e.tappedAt).getTime();
        if (Number.isFinite(ts) && ts <= cutoff) return false;
      }
      return true;
    })
    .sort((a, b) => new Date(b.tappedAt).getTime() - new Date(a.tappedAt).getTime());
  return valid.slice(0, limit);
}
