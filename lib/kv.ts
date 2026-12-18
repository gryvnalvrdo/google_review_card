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
const TAP_DEDUP_PREFIX = "tap_dedup:";
const TAP_VERSION_KEY = "tap:_version";
const INDEX_KEY = "card:_index";
const ALIAS_KEY = "card:_alias";
const STOK_INDEX = "stok:_index";
const STOK_TIMED = "stok:_timed";
const TAP_LOG_KEY = "tap_log";
const TAP_LOG_MAX = 25000;
const RAW_CHUNK_SIZE = 5000;
export const TAP_LOG_LIMIT = TAP_LOG_MAX;
const RESERVED_CARD_CODES = new Set(["_index", "_version", "_timed", "_alias"]);

export function isReservedCardCode(code: string): boolean {
  return RESERVED_CARD_CODES.has((code || "").trim().toLowerCase());
}

const kvUrl = process.env.KV_REST_API_URL || process.env.KV_REST_API_URL_KV_REST_API_URL;
const kvToken = process.env.KV_REST_API_TOKEN || process.env.KV_REST_API_URL_KV_REST_API_TOKEN;

const memoryStore = new Map<string, CardRecord>();
const aliasMemoryStore = new Map<string, string>();
const tapStore = new Map<string, number>();
const tapResetStore = new Map<string, number>();
const tapDedupStore = new Map<string, number>();
const stokStore = new Map<string, number>();
const tapLogStore: TapLogEntry[] = [];
let memoryTapVersion = 1;
let legacyStokSynced = false;

const hasKv = Boolean(kvUrl && kvToken);
const vercelKv = hasKv ? createClient({ url: kvUrl!, token: kvToken! }) : null;
const rawVercelKv = hasKv
  ? createClient({ url: kvUrl!, token: kvToken!, automaticDeserialization: false })
  : null;

function isProductionWithoutMemoryOverride(): boolean {
  if (process.env.VERCEL_ENV === "production") {
    return process.env.ALLOW_LOCAL_MEMORY_FALLBACK !== "1";
  }
  return process.env.NODE_ENV === "production" && process.env.ALLOW_LOCAL_MEMORY_FALLBACK !== "1";
}

function assertKvReady(): void {
  if (!hasKv && isProductionWithoutMemoryOverride()) {
    throw new Error("KV_REST_API_URL dan KV_REST_API_TOKEN belum dikonfigurasi pada environment produksi.");
  }
}

if (!hasKv && process.env.NODE_ENV !== "production" && memoryStore.size === 0) {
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
    aliasMemoryStore.set(s.code.toLowerCase(), s.code);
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
  const totalLen = await rawVercelKv.llen(TAP_LOG_KEY).catch(() => maxItems);
  const target = Math.min(totalLen || 0, maxItems, TAP_LOG_MAX);
  if (target <= 0) return [];

  const ranges: { start: number; end: number }[] = [];
  for (let offset = 0; offset < target; offset += RAW_CHUNK_SIZE) {
    ranges.push({
      start: offset,
      end: Math.min(offset + RAW_CHUNK_SIZE - 1, target - 1),
    });
  }

  const chunkResults = await Promise.all(
    ranges.map((r) => rawVercelKv.lrange<string>(TAP_LOG_KEY, r.start, r.end))
  );

  const all: string[] = [];
  for (const chunk of chunkResults) {
    if (!chunk || chunk.length === 0) continue;
    for (const item of chunk) {
      all.push(typeof item === "string" ? item : JSON.stringify(item));
    }
  }
  return all;
}

function cacheCardRecord(record: CardRecord): void {
  lastKnownCards.set(record.code, record);
  lastKnownCards.set(record.code.toLowerCase(), record);
}

export async function getCard(code: string): Promise<CardRecord | null> {
  assertKvReady();
  const trimmed = (code || "").trim();
  if (!trimmed) return null;
  const lower = trimmed.toLowerCase();
  const upper = trimmed.toUpperCase();
  const candidates = Array.from(new Set([trimmed, lower, upper]));

  if (hasKv && vercelKv) {
    try {
      const pipe = vercelKv.pipeline();
      for (const cand of candidates) {
        pipe.get<CardRecord>(KEY_PREFIX + cand);
      }
      pipe.hget<string>(ALIAS_KEY, lower);
      const results = await retryOrThrow(() => pipe.exec());

      for (let i = 0; i < candidates.length; i++) {
        const hit = results?.[i] as CardRecord | null | undefined;
        if (hit && hit.code) {
          cacheCardRecord(hit);
          return hit;
        }
      }

      const aliasCode = results?.[candidates.length] as string | null | undefined;
      if (aliasCode && typeof aliasCode === "string" && !candidates.includes(aliasCode)) {
        const aliased = await retryOrThrow(() => vercelKv!.get<CardRecord>(KEY_PREFIX + aliasCode));
        if (aliased && aliased.code) {
          cacheCardRecord(aliased);
          return aliased;
        }
      }

      lastKnownCards.delete(trimmed);
      lastKnownCards.delete(lower);
      return null;
    } catch (err) {
      const fallback =
        lastKnownCards.get(trimmed) || lastKnownCards.get(lower) || lastKnownCards.get(upper);
      if (fallback) {
        console.warn("KV fetch error, using last known card for code=" + trimmed, err);
        return fallback;
      }
      throw err;
    }
  }

  const direct = memoryStore.get(trimmed);
  if (direct) return direct;
  const aliasedKey = aliasMemoryStore.get(lower);
  if (aliasedKey) {
    const aliasedRecord = memoryStore.get(aliasedKey);
    if (aliasedRecord) return aliasedRecord;
  }
  for (const rec of memoryStore.values()) {
    if (rec.code.toLowerCase() === lower) {
      aliasMemoryStore.set(lower, rec.code);
      return rec;
    }
  }
  return null;
}

export async function findCardCaseInsensitive(code: string): Promise<CardRecord | null> {
  assertKvReady();
  const trimmed = (code || "").trim();
  if (!trimmed) return null;

  const fastHit = await getCard(trimmed);
  if (fastHit) return fastHit;

  if (hasKv && vercelKv) {
    const lower = trimmed.toLowerCase();
    const indexCodes = await vercelKv.smembers<string[]>(INDEX_KEY).catch(() => []);
    const matched = (indexCodes ?? []).find((c) => c.toLowerCase() === lower);
    if (matched) {
      const data = await vercelKv.get<CardRecord>(KEY_PREFIX + matched);
      if (data) {
        cacheCardRecord(data);
        vercelKv.hset(ALIAS_KEY, { [lower]: matched }).catch(() => {});
        return data;
      }
    }
  }

  return null;
}

export async function setCard(record: CardRecord): Promise<void> {
  assertKvReady();
  cacheCardRecord(record);

  if (hasKv && vercelKv) {
    await retryOrThrow(async () => {
      const pipe = vercelKv!.pipeline();
      pipe.set(KEY_PREFIX + record.code, record);
      pipe.sadd(INDEX_KEY, record.code);
      pipe.hset(ALIAS_KEY, { [record.code.toLowerCase()]: record.code });
      pipe.incr(TAP_VERSION_KEY);
      await pipe.exec();
    });
    return;
  }
  memoryTapVersion += 1;
  memoryStore.set(record.code, record);
  aliasMemoryStore.set(record.code.toLowerCase(), record.code);
}

export async function getTapVersion(): Promise<string> {
  assertKvReady();
  if (hasKv && vercelKv) {
    const v = await vercelKv.get<number | string>(TAP_VERSION_KEY).catch(() => null);
    return v !== null && v !== undefined ? String(v) : "0";
  }
  return String(memoryTapVersion);
}

export async function tryAcquireTapDedup(
  code: string,
  fingerprint: string,
  ttlSeconds = 5
): Promise<boolean> {
  assertKvReady();
  const hash = crypto
    .createHash("sha256")
    .update(`${code.toLowerCase()}|${fingerprint}`)
    .digest("hex")
    .slice(0, 16);

  if (hasKv && vercelKv) {
    const res = await vercelKv
      .set<number>(TAP_DEDUP_PREFIX + hash, 1, { nx: true, ex: ttlSeconds })
      .catch(() => "OK" as const);
    return res === "OK";
  }

  const now = Date.now();
  if (tapDedupStore.size > 1000) {
    for (const [k, exp] of tapDedupStore.entries()) {
      if (exp <= now) tapDedupStore.delete(k);
    }
  }
  const existingExp = tapDedupStore.get(hash);
  if (existingExp && existingExp > now) {
    return false;
  }
  tapDedupStore.set(hash, now + ttlSeconds * 1000);
  return true;
}

export async function recordTap(entry: TapLogEntry): Promise<void> {
  assertKvReady();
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
  assertKvReady();
  const resetTs = Date.now();
  if (hasKv && vercelKv) {
    await retryOrThrow(async () => {
      const pipe = vercelKv!.pipeline();
      pipe.del(TAP_PREFIX + code);
      pipe.set(TAP_RESET_PREFIX + code, resetTs);
      pipe.incr(TAP_VERSION_KEY);
      await pipe.exec();
    });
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
  assertKvReady();
  lastKnownCards.delete(code);
  lastKnownCards.delete(code.toLowerCase());
  if (hasKv && vercelKv) {
    await retryOrThrow(async () => {
      const pipe = vercelKv!.pipeline();
      pipe.del(KEY_PREFIX + code);
      pipe.del(TAP_PREFIX + code);
      pipe.del(TAP_RESET_PREFIX + code);
      pipe.srem(INDEX_KEY, code);
      pipe.hdel(ALIAS_KEY, code.toLowerCase());
      pipe.incr(TAP_VERSION_KEY);
      await pipe.exec();
    });
    return;
  }
  memoryTapVersion += 1;
  memoryStore.delete(code);
  aliasMemoryStore.delete(code.toLowerCase());
  tapStore.delete(code);
  tapResetStore.delete(code);
  for (let i = tapLogStore.length - 1; i >= 0; i--) {
    if (tapLogStore[i].code === code) {
      tapLogStore.splice(i, 1);
    }
  }
}

export async function incrementTapCount(code: string): Promise<void> {
  assertKvReady();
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
  assertKvReady();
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

export async function listActiveCardCodes(): Promise<string[]> {
  assertKvReady();
  if (hasKv && vercelKv) {
    const codes = await vercelKv.smembers<string[]>(INDEX_KEY);
    return codes ?? [];
  }
  return Array.from(memoryStore.keys());
}

export async function listCards(): Promise<(CardRecord & { tapCount: number })[]> {
  assertKvReady();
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
        cacheCardRecord(r);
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
  if (!hasKv || !vercelKv || legacyStokSynced) return;

  const legacyMembers = await vercelKv.smembers<string[]>(STOK_INDEX).catch(() => null);
  if (legacyMembers === null) return;
  if (legacyMembers.length > 0) {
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
  legacyStokSynced = true;
}

export async function addStokCodes(codes: string[]): Promise<void> {
  assertKvReady();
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
  assertKvReady();
  const trimmed = (code || "").trim();
  const lower = trimmed.toLowerCase();
  if (!lower) return;

  if (hasKv && vercelKv) {
    const current = await listStokCodes().catch(() => []);
    const targets = Array.from(
      new Set([trimmed, ...current.filter((c) => c.toLowerCase() === lower)])
    );
    if (targets.length === 0) return;
    await Promise.all([
      vercelKv.zrem(STOK_TIMED, ...targets),
      vercelKv.srem(STOK_INDEX, ...targets),
    ]);
    return;
  }
  for (const key of Array.from(stokStore.keys())) {
    if (key.toLowerCase() === lower) {
      stokStore.delete(key);
    }
  }
}

export async function listStokCodes(): Promise<string[]> {
  assertKvReady();
  if (hasKv && vercelKv) {
    if (!legacyStokSynced) {
      const [legacyMembers, timedMembers] = await Promise.all([
        vercelKv.smembers<string[]>(STOK_INDEX).catch(() => null),
        vercelKv.zrange<string[]>(STOK_TIMED, 0, -1),
      ]);
      if (legacyMembers && legacyMembers.length > 0) {
        await syncLegacyKvStok();
        const refreshed = await vercelKv.zrange<string[]>(STOK_TIMED, 0, -1);
        return refreshed ?? [];
      }
      if (legacyMembers !== null) {
        legacyStokSynced = true;
      }
      return timedMembers ?? [];
    }
    const members = await vercelKv.zrange<string[]>(STOK_TIMED, 0, -1);
    return members ?? [];
  }
  return Array.from(stokStore.keys());
}

export async function clearStok(): Promise<void> {
  assertKvReady();
  if (hasKv && vercelKv) {
    await Promise.all([vercelKv.del(STOK_TIMED), vercelKv.del(STOK_INDEX)]);
    return;
  }
  stokStore.clear();
}

export async function getStokCount(): Promise<number> {
  assertKvReady();
  if (hasKv && vercelKv) {
    await syncLegacyKvStok();
    const n = await vercelKv.zcard(STOK_TIMED);
    return n ?? 0;
  }
  return stokStore.size;
}

export async function getTapLogs(limit = 50): Promise<TapLogEntry[]> {
  assertKvReady();
  if (hasKv && vercelKv && rawVercelKv) {
    const activeMetaPromise = vercelKv
      .smembers<string[]>(INDEX_KEY)
      .then(async (activeCodesList) => {
        if (!activeCodesList || activeCodesList.length === 0) {
          return { activeCodes: new Set<string>(), resetMap: new Map<string, number>() };
        }
        const resetKeys = activeCodesList.map((c) => TAP_RESET_PREFIX + c);
        const resetRaw = await vercelKv!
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
        return { activeCodes: new Set(activeCodesList), resetMap };
      });

    const initialCount = limit <= 200 ? Math.max(limit * 4, 500) : 0;
    const rawInitialPromise =
      limit <= 200
        ? rawVercelKv.lrange<string>(TAP_LOG_KEY, 0, initialCount - 1)
        : readRawTapLogChunks(limit >= TAP_LOG_MAX ? TAP_LOG_MAX : Math.min(limit + 500, TAP_LOG_MAX));

    const [{ activeCodes, resetMap }, rawInitial] = await Promise.all([
      activeMetaPromise,
      rawInitialPromise,
    ]);

    if (activeCodes.size === 0 || !rawInitial || rawInitial.length === 0) return [];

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

    let validLogs = filterValidEntries(rawInitial);
    if (limit <= 200 && validLogs.length < limit && rawInitial.length >= initialCount) {
      const allRaw = await readRawTapLogChunks(TAP_LOG_MAX);
      validLogs = filterValidEntries(allRaw);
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
