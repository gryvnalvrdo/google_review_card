const ALLOWED_GOOGLE_HOSTS = new Set([
  "search.google.com",
  "maps.google.com",
  "maps.google.co.id",
  "www.google.com",
  "google.com",
  "www.google.co.id",
  "google.co.id",
  "g.page",
  "maps.app.goo.gl",
  "goo.gl",
  "g.co",
]);

const ALLOWED_INSTAGRAM_HOSTS = new Set([
  "instagram.com",
  "www.instagram.com",
  "m.instagram.com",
  "instagr.am",
]);

const INSTAGRAM_RESERVED_SEGMENTS = new Set([
  "p",
  "reel",
  "reels",
  "stories",
  "tv",
  "explore",
  "accounts",
  "direct",
]);

const BLOCKED_GOOGLE_PATHS = [
  "/url",
  "/amp",
  "/aclk",
  "/interstitial",
  "/pagead",
  "/accounts",
  "/setprefs",
  "/sorry",
];

const BLOCKED_INSTAGRAM_PATHS = ["/accounts", "/linkshim", "/o", "/l"];

function stripInvisibleChars(value: string): string {
  return (value || "").replace(/[\u200B-\u200D\uFEFF\r\n\t]/g, "").trim();
}

function hasBlockedPathPrefix(pathname: string, blockedPrefixes: string[]): boolean {
  const normalized = pathname.toLowerCase();
  return blockedPrefixes.some(
    (prefix) => normalized === prefix || normalized.startsWith(`${prefix}/`)
  );
}

export type GoogleInputParseResult = {
  kind: "empty" | "placeid" | "url" | "invalid";
  placeId?: string;
  reviewUrl: string;
  suggestedStoreName?: string;
  error?: string;
};

export function isInstagramUrl(url?: string): boolean {
  const cleaned = stripInvisibleChars(url || "");
  if (!cleaned) return false;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    if (parsed.username || parsed.password) return false;
    return ALLOWED_INSTAGRAM_HOSTS.has(parsed.hostname.toLowerCase());
  } catch {
    return false;
  }
}

export function isInstagramPostOrReelUrl(url?: string): boolean {
  if (!isInstagramUrl(url)) return false;
  try {
    const parsed = new URL(stripInvisibleChars(url!));
    const segments = parsed.pathname.split("/").filter(Boolean);
    return (
      segments.length >= 2 &&
      ["p", "reel", "reels", "stories", "tv"].includes(segments[0].toLowerCase())
    );
  } catch {
    return false;
  }
}

export function extractInstagramUsername(urlOrUsername?: string): string {
  const trimmed = stripInvisibleChars(urlOrUsername || "");
  if (!trimmed) return "";

  const looksLikeInstagramDomain = /^(?:https?:\/\/)?(?:www\.|m\.)?(?:instagram\.com|instagr\.am)(?:\/|$)/i.test(
    trimmed
  );
  if (/^https?:\/\//i.test(trimmed) || looksLikeInstagramDomain) {
    try {
      const candidate = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
      const parsed = new URL(candidate);
      if (parsed.username || parsed.password) return "";
      if (!ALLOWED_INSTAGRAM_HOSTS.has(parsed.hostname.toLowerCase())) return "";
      const segments = parsed.pathname.split("/").filter(Boolean);
      if (segments.length === 0 || INSTAGRAM_RESERVED_SEGMENTS.has(segments[0].toLowerCase())) {
        return "";
      }
      return segments[0].replace(/[^a-zA-Z0-9._]/g, "");
    } catch {
      return "";
    }
  }

  let clean = trimmed.replace(/^@+/, "");
  clean = clean.split("/")[0].split("?")[0].replace(/[^a-zA-Z0-9._]/g, "").trim();
  if (!clean || INSTAGRAM_RESERVED_SEGMENTS.has(clean.toLowerCase())) return "";
  return clean;
}

export function formatInstagramUrl(input: string): string {
  const raw = stripInvisibleChars(input || "");
  if (!raw) return "";

  const looksLikeUrlOrDomain =
    /^https?:\/\//i.test(raw) ||
    /^(?:www\.|m\.)?(?:instagram\.com|instagr\.am)(?:\/|$)/i.test(raw);

  if (looksLikeUrlOrDomain) {
    const candidate = /^https?:\/\//i.test(raw) ? raw : `https://${raw}`;
    if (!isInstagramUrl(candidate)) return "";
    try {
      const parsed = new URL(candidate);
      const pathname = parsed.pathname.replace(/\/+$/, "").replace(/[<>"'\\]/g, "");
      if (!pathname || pathname === "/" || hasBlockedPathPrefix(pathname, BLOCKED_INSTAGRAM_PATHS)) {
        return "";
      }
      return `https://www.instagram.com${pathname}/`;
    } catch {
      return "";
    }
  }

  const username = extractInstagramUsername(raw);
  if (!username) return "";
  return `https://www.instagram.com/${username}/`;
}

export function getTargetType(url?: string): "google" | "instagram" {
  return isInstagramUrl(url) ? "instagram" : "google";
}

export function getInstagramDeepLinks(urlOrUsername: string): {
  username: string;
  isDirectContent: boolean;
  webUrl: string;
  iosUrl: string;
  androidIntent: string;
} {
  const clean = stripInvisibleChars(urlOrUsername || "");
  const formatted = formatInstagramUrl(clean);
  const webUrl = formatted || "https://www.instagram.com/";
  const username = extractInstagramUsername(clean);

  if (formatted && isInstagramPostOrReelUrl(formatted)) {
    try {
      const parsed = new URL(formatted);
      const pathname = parsed.pathname.replace(/^\/|\/$/g, "").replace(/[^a-zA-Z0-9/_-]/g, "");
      if (pathname) {
        return {
          username: "",
          isDirectContent: true,
          webUrl,
          iosUrl: webUrl,
          androidIntent: `intent://www.instagram.com/${pathname}/#Intent;package=com.instagram.android;scheme=https;S.browser_fallback_url=${encodeURIComponent(webUrl)};end;`,
        };
      }
    } catch {}
  }

  return {
    username,
    isDirectContent: false,
    webUrl,
    iosUrl: username ? `instagram://user?username=${encodeURIComponent(username)}` : webUrl,
    androidIntent: username
      ? `intent://www.instagram.com/${encodeURIComponent(username)}/#Intent;package=com.instagram.android;scheme=https;S.browser_fallback_url=${encodeURIComponent(webUrl)};end;`
      : `intent://www.instagram.com/#Intent;package=com.instagram.android;scheme=https;S.browser_fallback_url=${encodeURIComponent(webUrl)};end;`,
  };
}

export function isAllowedReviewUrl(url: string): boolean {
  const cleaned = stripInvisibleChars(url);
  if (!cleaned) return false;
  try {
    const parsed = new URL(cleaned);
    if (parsed.protocol !== "https:" && parsed.protocol !== "http:") return false;
    if (parsed.username || parsed.password) return false;
    const host = parsed.hostname.toLowerCase();
    const path = parsed.pathname.toLowerCase();

    if (ALLOWED_INSTAGRAM_HOSTS.has(host)) {
      if (!path || path === "/") return false;
      if (hasBlockedPathPrefix(path, BLOCKED_INSTAGRAM_PATHS)) return false;
      return true;
    }

    if (ALLOWED_GOOGLE_HOSTS.has(host)) {
      if (host === "goo.gl") {
        return path === "/maps" || path.startsWith("/maps/");
      }
      if (hasBlockedPathPrefix(path, BLOCKED_GOOGLE_PATHS)) {
        return false;
      }
      return true;
    }

    return false;
  } catch {
    return false;
  }
}

export function normalizeReviewUrl(rawInput: string): string | null {
  const cleaned = stripInvisibleChars(rawInput);
  if (!cleaned) return null;

  if (/^(?:javascript|data|vbscript|file|blob):/i.test(cleaned)) {
    return null;
  }

  if (/^(?:ChIJ[a-zA-Z0-9_-]{10,120}|(?:GhIJ|E[a-zA-Z])[a-zA-Z0-9_-]{18,120})$/.test(cleaned)) {
    return `https://search.google.com/local/writereview?placeid=${cleaned}`;
  }

  let candidate = cleaned;
  if (!/^https?:\/\//i.test(cleaned)) {
    if (
      /^(?:www\.|m\.)?(?:search\.google\.com|maps\.google\.com|maps\.google\.co\.id|google\.com|google\.co\.id|g\.page|maps\.app\.goo\.gl|goo\.gl|g\.co|instagram\.com|instagr\.am)(?:\/|\?|$)/i.test(
        cleaned
      )
    ) {
      candidate = `https://${cleaned}`;
    } else {
      return null;
    }
  }

  try {
    const parsed = new URL(candidate);
    if (parsed.protocol === "http:") {
      parsed.protocol = "https:";
    }
    const normalized = parsed.toString();
    return isAllowedReviewUrl(normalized) ? normalized : null;
  } catch {
    return null;
  }
}

export function parseGoogleMapsOrPlaceId(rawInput: string): GoogleInputParseResult {
  const raw = stripInvisibleChars(rawInput);
  if (!raw) {
    return { kind: "empty", reviewUrl: "" };
  }

  if (/^(?:javascript|data|vbscript|file|blob):/i.test(raw)) {
    return {
      kind: "invalid",
      reviewUrl: "",
      error: "Format tautan tidak diizinkan demi keamanan.",
    };
  }

  const hasAnyScheme = /^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(raw);
  const looksLikeUrl =
    /^https?:\/\//i.test(raw) ||
    /^(?:www\.)?(?:search\.google\.|google\.|g\.page|maps\.app\.goo\.gl|goo\.gl|g\.co|maps\.google\.)/i.test(
      raw
    );

  if (looksLikeUrl || hasAnyScheme) {
    const candidateUrl = /^https?:\/\//i.test(raw)
      ? raw
      : hasAnyScheme
        ? raw
        : `https://${raw}`;

    if (!isAllowedReviewUrl(candidateUrl) || isInstagramUrl(candidateUrl)) {
      return {
        kind: "invalid",
        reviewUrl: "",
        error: "Link harus berasal dari domain resmi Google Review atau Google Maps.",
      };
    }

    let safeUrl = candidateUrl;
    try {
      const parsed = new URL(candidateUrl);
      if (parsed.protocol === "http:") {
        parsed.protocol = "https:";
      }
      safeUrl = parsed.toString();
    } catch {
      return {
        kind: "invalid",
        reviewUrl: "",
        error: "Link harus berasal dari domain resmi Google Review atau Google Maps.",
      };
    }

    const placeNameMatch = safeUrl.match(/\/maps\/place\/([^/@?#]+)/i);
    const suggestedStoreName = placeNameMatch?.[1]
      ? decodeURIComponent(placeNameMatch[1]).replace(/\+/g, " ").trim()
      : undefined;

    const placeIdParamMatch = safeUrl.match(/[?&]placeid=([a-zA-Z0-9_-]{10,120})/i);
    if (placeIdParamMatch?.[1]) {
      return {
        kind: "placeid",
        placeId: placeIdParamMatch[1],
        reviewUrl: `https://search.google.com/local/writereview?placeid=${placeIdParamMatch[1]}`,
        suggestedStoreName,
      };
    }

    const chijMatch = safeUrl.match(/(ChIJ[a-zA-Z0-9_-]{10,120})/);
    if (chijMatch?.[1]) {
      return {
        kind: "placeid",
        placeId: chijMatch[1],
        reviewUrl: `https://search.google.com/local/writereview?placeid=${chijMatch[1]}`,
        suggestedStoreName,
      };
    }

    return {
      kind: "url",
      reviewUrl: safeUrl,
      suggestedStoreName,
    };
  }

  const standalonePlaceParamMatch = raw.match(/^(?:[?&])?placeid=([a-zA-Z0-9_-]{10,120})$/i);
  if (standalonePlaceParamMatch?.[1]) {
    const placeId = standalonePlaceParamMatch[1];
    return {
      kind: "placeid",
      placeId,
      reviewUrl: `https://search.google.com/local/writereview?placeid=${placeId}`,
    };
  }

  if (/^ChIJ[a-zA-Z0-9_-]{10,120}$/.test(raw) || /^(?:GhIJ|E[a-zA-Z])[a-zA-Z0-9_-]{18,120}$/.test(raw)) {
    return {
      kind: "placeid",
      placeId: raw,
      reviewUrl: `https://search.google.com/local/writereview?placeid=${raw}`,
    };
  }

  return {
    kind: "invalid",
    reviewUrl: "",
    error: "Masukkan Google Place ID yang valid atau tempel tautan resmi Google Maps.",
  };
}

export function getPublicGoogleReviewUrl(url?: string, storeName?: string): string {
  const storeFallback =
    storeName && storeName.trim()
      ? `https://www.google.com/search?q=${encodeURIComponent(storeName.trim())}`
      : "";

  if (url && isInstagramUrl(url)) {
    return formatInstagramUrl(url);
  }

  if (!url) return storeFallback;
  let clean = stripInvisibleChars(url);
  if (!clean) return storeFallback;

  const normalized = normalizeReviewUrl(clean);
  if (!normalized) return storeFallback;
  clean = normalized;

  const matchPlaceId = clean.match(/placeid=([a-zA-Z0-9_\-]+)/i);
  if (matchPlaceId && matchPlaceId[1]) {
    return `https://search.google.com/local/reviews?placeid=${matchPlaceId[1]}`;
  }

  const gPageMatch = clean.match(/g\.page\/([^/?#]+)/i);
  if (gPageMatch && gPageMatch[1] && gPageMatch[1].toLowerCase() !== "r") {
    const slug = decodeURIComponent(gPageMatch[1]).replace(/[-_]/g, " ");
    return `https://www.google.com/search?q=${encodeURIComponent(slug)}`;
  }

  clean = clean.replace(/\/local\/writereview/gi, "/local/reviews");
  clean = clean.replace(/\/writereview/gi, "");
  clean = clean.replace(/([?&])writereview(=[^&#]*)?(&|$)/gi, (_, p1, _p2, p3) => {
    return p3 === "&" ? p1 : "";
  });
  clean = clean.replace(/[?&]$/, "");

  if (!clean || !isAllowedReviewUrl(clean)) {
    return storeFallback;
  }

  return clean;
}
