import crypto from "crypto";
import { NextRequest, NextResponse } from "next/server";
import { waitUntil } from "@vercel/functions";
import {
  getCard,
  isMissRateLimited,
  isReservedCardCode,
  recordCardMiss,
  recordTap,
  tryAcquireTapDedup,
  tryAcquireTapWriteBudget,
  type CardRecord,
} from "../../../lib/kv";
import { extractClientIp, isAdminLoggedIn } from "../../../lib/auth";
import {
  getInstagramDeepLinks,
  isInstagramUrl,
  normalizeReviewUrl,
} from "../../../lib/redirect";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const REDIRECT_SECURITY_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate",
  Pragma: "no-cache",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
};

const NO_CACHE_HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  ...REDIRECT_SECURITY_HEADERS,
};

const NOT_ACTIVE_HTML = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <title>Kartu Belum Aktif</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        font-family: "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: #0B0D12;
        color: #E6EAF2;
        min-height: 100vh;
        min-height: 100dvh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
      }
      .card {
        background: #12151E;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 16px;
        padding: 32px 24px;
        text-align: center;
        max-width: 380px;
        width: 100%;
      }
      .icon {
        width: 48px;
        height: 48px;
        background: rgba(244, 63, 94, 0.12);
        border: 1px solid rgba(244, 63, 94, 0.25);
        border-radius: 12px;
        display: flex;
        align-items: center;
        justify-content: center;
        margin: 0 auto 18px;
        color: #FB7185;
      }
      h1 { font-size: 1.15rem; font-weight: 700; margin-bottom: 10px; letter-spacing: -0.01em; }
      p { color: #9BA3B4; font-size: 0.875rem; line-height: 1.6; }
      .pill {
        display: inline-flex;
        align-items: center;
        gap: 6px;
        margin-top: 20px;
        padding: 6px 12px;
        background: rgba(255, 255, 255, 0.04);
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 9999px;
        font-size: 0.75rem;
        color: #9BA3B4;
        font-weight: 500;
      }
    </style>
  </head>
  <body>
    <div class="card">
      <div class="icon">
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect width="18" height="11" x="3" y="11" rx="2" ry="2"/>
          <path d="M7 11V7a5 5 0 0 1 10 0v4"/>
        </svg>
      </div>
      <h1>Kartu Belum Aktif</h1>
      <p>Kartu ini belum terhubung ke toko manapun. Hubungi penyedia kartu Anda untuk mengaktifkannya.</p>
      <div class="pill">Belum terdaftar di sistem</div>
    </div>
  </body>
</html>`;

const RATE_LIMITED_HTML = `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <title>Terlalu Banyak Permintaan</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        font-family: "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: #0B0D12;
        color: #E6EAF2;
        min-height: 100vh;
        min-height: 100dvh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
      }
      .card {
        background: #12151E;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 16px;
        padding: 32px 24px;
        text-align: center;
        max-width: 380px;
        width: 100%;
      }
      h1 { font-size: 1.15rem; font-weight: 700; margin-bottom: 10px; }
      p { color: #9BA3B4; font-size: 0.875rem; line-height: 1.6; }
    </style>
  </head>
  <body>
    <div class="card">
      <h1>Terlalu Banyak Permintaan</h1>
      <p>Permintaan kode tidak valid terlalu sering terdeteksi. Silakan tunggu sekitar 1 menit sebelum mencoba kembali.</p>
    </div>
  </body>
</html>`;

function retryHtml(code: string) {
  const retryPath = `/c/${encodeURIComponent(code)}`;
  return `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <title>Menghubungkan...</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <meta http-equiv="refresh" content="2;url=${retryPath}" />
    <style>
      *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        font-family: "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: #0B0D12;
        color: #E6EAF2;
        min-height: 100vh;
        min-height: 100dvh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
      }
      .card {
        background: #12151E;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 16px;
        padding: 32px 24px;
        text-align: center;
        max-width: 380px;
        width: 100%;
      }
      .spinner {
        width: 36px;
        height: 36px;
        border: 2.5px solid rgba(99, 102, 241, 0.2);
        border-top-color: #818CF8;
        border-radius: 50%;
        animation: spin 0.75s linear infinite;
        margin: 0 auto 18px;
      }
      @keyframes spin { to { transform: rotate(360deg); } }
      @media (prefers-reduced-motion: reduce) {
        .spinner { animation: none; }
      }
      h1 { font-size: 1.15rem; font-weight: 700; margin-bottom: 8px; }
      p { color: #9BA3B4; font-size: 0.875rem; line-height: 1.6; }
      .btn-retry {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-height: 44px;
        margin-top: 20px;
        padding: 10px 18px;
        border-radius: 10px;
        background: #4F46E5;
        color: #FFFFFF;
        font-size: 0.875rem;
        font-weight: 600;
        text-decoration: none;
      }
      .btn-retry:hover { background: #4338CA; }
    </style>
  </head>
  <body>
    <div class="card">
      <div class="spinner"></div>
      <h1>Menghubungkan...</h1>
      <p>Sedang menyambungkan ke halaman toko. Halaman akan dialihkan otomatis dalam beberapa detik.</p>
      <a class="btn-retry" href="${retryPath}">Coba Lagi Sekarang</a>
    </div>
  </body>
</html>`;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function safeJsonForScript(value: unknown): string {
  return JSON.stringify(value)
    .replace(/</g, "\\u003c")
    .replace(/>/g, "\\u003e")
    .replace(/&/g, "\\u0026")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}

function isLikelyPrefetchOrBot(req: NextRequest): boolean {
  if (req.method === "HEAD") return true;
  const purpose = (
    req.headers.get("purpose") ||
    req.headers.get("sec-purpose") ||
    req.headers.get("sec-fetch-purpose") ||
    req.headers.get("x-purpose") ||
    req.headers.get("x-moz") ||
    ""
  ).toLowerCase();
  if (purpose.includes("prefetch") || purpose.includes("preview") || purpose.includes("prerender")) {
    return true;
  }
  if (req.headers.get("next-router-prefetch") || req.headers.get("x-middleware-prefetch")) {
    return true;
  }

  const fetchMode = (req.headers.get("sec-fetch-mode") || "").trim().toLowerCase();
  if (fetchMode && fetchMode !== "navigate") {
    return true;
  }
  const fetchDest = (req.headers.get("sec-fetch-dest") || "").trim().toLowerCase();
  if (fetchDest && fetchDest !== "document") {
    return true;
  }

  const ua = (req.headers.get("user-agent") || "").trim();
  if (!ua) {
    return true;
  }
  if (/\bCFNetwork\b/i.test(ua) && !/Safari|Mobile\//i.test(ua)) {
    return true;
  }
  return /WhatsApp|TelegramBot|facebookexternalhit|Facebot|Meta-ExternalAgent|Meta-ExternalFetcher|Twitterbot|Slackbot|Slack-ImgProxy|Discordbot|LinkedInBot|Googlebot|bingbot|Applebot|Line-Poker|Linespider|Pinterestbot|Embedly|Quora Link Preview|vkShare|Viber|SkypeUriPreview|Snap URL Preview|SnapchatAds|LinkPresentation|AppleCoreMedia|Bytespider|GPTBot|ChatGPT-User|ClaudeBot|PerplexityBot|OAI-SearchBot|CCBot|AhrefsBot|SemrushBot|MJ12bot|DotBot|YandexBot|Baiduspider|DuckDuckBot|Sogou|Exabot|ia_archiver|PetalBot|Amazonbot|MetaInspector|Mediapartners-Google|AdsBot-Google|Google-InspectionTool|GoogleOther|Chrome-Lighthouse|GTmetrix|StatusCake|Site24x7|Checkly|vercel-screenshot|UptimeRobot|Pingdom|Better Stack|Datadog|HeadlessChrome|PhantomJS|Playwright|Puppeteer|curl\/|Wget\/|python-requests|python-urllib|python-httpx|aiohttp|HttpClient|Java\/|okhttp|Apache-HttpClient|libwww-perl|GuzzleHttp|PowerShell|Invoke-WebRequest|HTTPie|Insomnia|Scrapy|Selenium|WebDriver|Cypress|PostmanRuntime|Go-http-client|axios\/|node-fetch|undici|superagent|Deno\/|Bun\/|k6\/|wrk\//i.test(
    ua
  );
}

function instagramBridgeHtml(
  storeName: string,
  deepLinks: {
    username: string;
    isDirectContent: boolean;
    webUrl: string;
    iosUrl: string;
    androidIntent: string;
  },
  isPreview: boolean
) {
  const displayTitle = escapeHtml(storeName || (deepLinks.username ? `@${deepLinks.username}` : "Instagram"));
  const handleText = deepLinks.username ? `@${escapeHtml(deepLinks.username)}` : "";
  const instructionText = deepLinks.isDirectContent
    ? "Ketuk tombol di bawah untuk membuka tautan toko langsung di aplikasi Instagram."
    : "Ketuk tombol di bawah untuk membuka profil toko langsung di aplikasi Instagram.";

  return `<!doctype html>
<html lang="id">
  <head>
    <meta charset="utf-8" />
    <title>${displayTitle} (Instagram)</title>
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
      body {
        font-family: "Inter", system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
        background: #0B0D12;
        color: #E6EAF2;
        min-height: 100vh;
        min-height: 100dvh;
        display: flex;
        align-items: center;
        justify-content: center;
        padding: 20px;
      }
      .card {
        background: #12151E;
        border: 1px solid rgba(255, 255, 255, 0.08);
        border-radius: 16px;
        padding: 28px 24px;
        text-align: center;
        max-width: 390px;
        width: 100%;
      }
      .preview-tag {
        display: inline-block;
        margin-bottom: 16px;
        padding: 4px 10px;
        border-radius: 9999px;
        background: rgba(245, 158, 11, 0.12);
        border: 1px solid rgba(245, 158, 11, 0.3);
        color: #FBBF24;
        font-size: 0.72rem;
        font-weight: 600;
      }
      .icon-wrap {
        width: 56px;
        height: 56px;
        margin: 0 auto 16px;
        border-radius: 14px;
        background: rgba(244, 63, 94, 0.12);
        border: 1px solid rgba(244, 63, 94, 0.25);
        display: flex;
        align-items: center;
        justify-content: center;
        color: #FB7185;
      }
      h1 { font-size: 1.2rem; font-weight: 700; margin-bottom: 4px; color: #E6EAF2; }
      .handle {
        color: #FB7185;
        font-weight: 600;
        font-size: 0.875rem;
        margin-bottom: 14px;
      }
      p { color: #9BA3B4; font-size: 0.85rem; line-height: 1.6; margin-bottom: 20px; }
      .btn-primary {
        display: flex;
        align-items: center;
        justify-content: center;
        gap: 8px;
        width: 100%;
        min-height: 44px;
        padding: 12px 18px;
        background: #E11D48;
        color: #FFFFFF;
        font-weight: 600;
        font-size: 0.9rem;
        border-radius: 10px;
        text-decoration: none;
        transition: background-color 0.15s ease;
      }
      .btn-primary:hover { background: #BE123C; }
      .btn-secondary {
        display: inline-flex;
        align-items: center;
        justify-content: center;
        min-height: 44px;
        margin-top: 12px;
        color: #9BA3B4;
        font-size: 0.825rem;
        text-decoration: none;
        padding: 10px 16px;
        border-radius: 10px;
      }
      .btn-secondary:hover { color: #E6EAF2; }
    </style>
  </head>
  <body>
    <div class="card">
      ${isPreview ? `<div class="preview-tag">Mode Tes Admin: Tap tidak dicatat</div>` : ""}
      <div class="icon-wrap">
        <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">
          <rect width="20" height="20" x="2" y="2" rx="5" ry="5"/>
          <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z"/>
          <line x1="17.5" x2="17.51" y1="6.5" y2="6.5"/>
        </svg>
      </div>
      <h1>${displayTitle}</h1>
      ${handleText ? `<div class="handle">${handleText}</div>` : ""}
      <p>${instructionText}</p>
      <a id="app-btn" class="btn-primary" href="${escapeHtml(deepLinks.webUrl)}">
        <span>Buka Aplikasi Instagram</span>
      </a>
      <div>
        <a id="web-fallback-link" class="btn-secondary" href="${escapeHtml(deepLinks.webUrl)}">
          Buka di browser web
        </a>
      </div>
    </div>
    <script>
      (function() {
        try {
          if (window.history && window.history.replaceState) {
            var currentUrl = new URL(window.location.href);
            if (!currentUrl.searchParams.has("preview") && currentUrl.searchParams.get("opened") !== "1") {
              currentUrl.searchParams.set("opened", "1");
              window.history.replaceState(null, "", currentUrl.pathname + currentUrl.search);
            }
          }
        } catch (e) {}
        var userAgent = navigator.userAgent || navigator.vendor || window.opera || "";
        var isIOS = /iPad|iPhone|iPod/.test(userAgent) && !window.MSStream;
        var isAndroid = /Android/i.test(userAgent);
        var isInAppWebView = /FBAN|FBAV|Instagram|Line\\/|MicroMessenger|;\\s*wv\\b|\\bwv\\)/i.test(userAgent);
        var isDirectContent = ${safeJsonForScript(deepLinks.isDirectContent)};
        var webUrl = ${safeJsonForScript(deepLinks.webUrl)};
        var iosUrl = ${safeJsonForScript(deepLinks.iosUrl)};
        var androidIntent = ${safeJsonForScript(deepLinks.androidIntent)};
        var targetDeepLink = isIOS ? (isDirectContent ? webUrl : iosUrl) : (isAndroid && !isInAppWebView ? androidIntent : webUrl);
        var appBtn = document.getElementById("app-btn");
        if (appBtn) {
          appBtn.href = targetDeepLink;
        }
        var fallbackTimer = null;
        function cancelFallback() {
          if (fallbackTimer) {
            clearTimeout(fallbackTimer);
            fallbackTimer = null;
          }
        }
        window.addEventListener("pagehide", cancelFallback);
        window.addEventListener("blur", cancelFallback);
        document.addEventListener("visibilitychange", function() {
          if (document.hidden) cancelFallback();
        });
        if (isAndroid && !isInAppWebView) {
          try {
            window.location.href = androidIntent;
          } catch (e) {}
        } else if (isIOS && !isDirectContent) {
          try {
            window.location.href = iosUrl;
            fallbackTimer = setTimeout(function() {
              if (!document.hidden) {
                window.location.replace(webUrl);
              }
            }, 1400);
          } catch (e) {}
        } else if (isIOS && isDirectContent) {
          try {
            setTimeout(function() {
              window.location.href = webUrl;
            }, 120);
          } catch (e) {}
        }
      })();
    </script>
  </body>
</html>`;
}

type CardLookupOutcome =
  | { kind: "rate_limited" }
  | { kind: "inactive" }
  | { kind: "kv_error"; code: string }
  | { kind: "ok"; code: string; card: CardRecord; targetUrl: string; clientIp: string };

async function resolveCardTarget(req: NextRequest, rawCodeParam: string): Promise<CardLookupOutcome> {
  const clientIp = extractClientIp(req);
  if (isMissRateLimited(clientIp)) {
    return { kind: "rate_limited" };
  }

  const code = (rawCodeParam || "").replace(/[\u200B-\u200D\uFEFF]/g, "").trim();
  if (!/^[a-zA-Z0-9_-]{1,20}$/.test(code) || isReservedCardCode(code)) {
    recordCardMiss(clientIp);
    return { kind: "inactive" };
  }

  let card: CardRecord | null = null;
  try {
    card = await getCard(code);
  } catch (err) {
    console.error("KV connection error on tap code=" + code, err);
    return { kind: "kv_error", code };
  }

  if (!card) {
    recordCardMiss(clientIp);
    return { kind: "inactive" };
  }

  let targetUrl = normalizeReviewUrl(card.googleReviewUrl || "");
  if (!targetUrl) {
    if (card.storeName && card.storeName.trim()) {
      targetUrl = `https://www.google.com/search?q=${encodeURIComponent(card.storeName.trim())}+ulasan`;
    } else {
      return { kind: "inactive" };
    }
  }

  return { kind: "ok", code, card, targetUrl, clientIp };
}

export async function HEAD(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const resolvedParams = await params;
  const outcome = await resolveCardTarget(req, resolvedParams?.code || "");

  if (outcome.kind === "rate_limited") {
    return new NextResponse(null, {
      status: 429,
      headers: {
        ...NO_CACHE_HEADERS,
        "Retry-After": "60",
      },
    });
  }

  if (outcome.kind === "kv_error") {
    return new NextResponse(null, {
      status: 503,
      headers: {
        ...NO_CACHE_HEADERS,
        "Retry-After": "2",
      },
    });
  }

  if (outcome.kind === "inactive") {
    return new NextResponse(null, {
      status: 200,
      headers: NO_CACHE_HEADERS,
    });
  }

  if (isInstagramUrl(outcome.targetUrl)) {
    const userAgent = req.headers.get("user-agent") || "";
    const isMobile = /Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(userAgent);
    if (isMobile) {
      return new NextResponse(null, {
        status: 200,
        headers: NO_CACHE_HEADERS,
      });
    }
  }

  return new NextResponse(null, {
    status: 302,
    headers: {
      ...REDIRECT_SECURITY_HEADERS,
      Location: outcome.targetUrl,
    },
  });
}

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  const resolvedParams = await params;
  const outcome = await resolveCardTarget(req, resolvedParams?.code || "");

  if (outcome.kind === "rate_limited") {
    return new NextResponse(RATE_LIMITED_HTML, {
      status: 429,
      headers: {
        ...NO_CACHE_HEADERS,
        "Retry-After": "60",
      },
    });
  }

  if (outcome.kind === "kv_error") {
    return new NextResponse(retryHtml(outcome.code), {
      status: 503,
      headers: {
        ...NO_CACHE_HEADERS,
        "Retry-After": "2",
      },
    });
  }

  if (outcome.kind === "inactive") {
    return new NextResponse(NOT_ACTIVE_HTML, {
      status: 200,
      headers: NO_CACHE_HEADERS,
    });
  }

  const { code, card, targetUrl, clientIp } = outcome;
  const wantsPreview = req.nextUrl.searchParams.get("preview") === "1";
  const isPreview = wantsPreview ? await isAdminLoggedIn().catch(() => false) : false;
  const isTargetInstagram = isInstagramUrl(targetUrl);
  const isReopenedInstagramTab =
    isTargetInstagram && req.nextUrl.searchParams.get("opened") === "1";

  const canonicalCode = card.code || code;
  const dedupCookieName = `rc_d_${crypto
    .createHash("sha256")
    .update(canonicalCode.toLowerCase())
    .digest("hex")
    .slice(0, 8)}`;
  const hasDedupCookie = req.cookies.get(dedupCookieName)?.value === "1";
  const likelyBotOrPrefetch = isLikelyPrefetchOrBot(req);
  const skipTracking =
    isPreview || isReopenedInstagramTab || hasDedupCookie || likelyBotOrPrefetch;

  if (!skipTracking) {
    const tapFingerprint = `${clientIp}|${(req.headers.get("user-agent") || "").slice(0, 120)}`;
    const tappedAt = new Date().toISOString();
    const storeName = card.storeName;

    const trackPromise = (async () => {
      const dedupOk = await tryAcquireTapDedup(canonicalCode, tapFingerprint, 30);
      if (!dedupOk) return;
      const budgetOk = await tryAcquireTapWriteBudget(clientIp, canonicalCode);
      if (!budgetOk) return;
      await recordTap({
        code: canonicalCode,
        storeName,
        tappedAt,
      });
    })().catch((err) => {
      console.error("Failed to record tap for code=" + canonicalCode, err);
    });

    try {
      waitUntil(trackPromise);
    } catch {}
  }

  let response: NextResponse;

  if (isTargetInstagram) {
    const userAgent = req.headers.get("user-agent") || "";
    const isMobile = /Android|iPhone|iPad|iPod|Mobile|webOS|BlackBerry|IEMobile|Opera Mini/i.test(userAgent);

    if (isMobile) {
      const deepLinks = getInstagramDeepLinks(targetUrl);
      response = new NextResponse(instagramBridgeHtml(card.storeName, deepLinks, isPreview), {
        status: 200,
        headers: {
          ...NO_CACHE_HEADERS,
          ...(isPreview ? { "X-ReviewCard-Preview": "1" } : {}),
        },
      });
    } else {
      response = NextResponse.redirect(targetUrl, {
        status: 302,
        headers: {
          ...REDIRECT_SECURITY_HEADERS,
          ...(isPreview ? { "X-ReviewCard-Preview": "1" } : {}),
        },
      });
    }
  } else {
    response = NextResponse.redirect(targetUrl, {
      status: 302,
      headers: {
        ...REDIRECT_SECURITY_HEADERS,
        ...(isPreview ? { "X-ReviewCard-Preview": "1" } : {}),
      },
    });
  }

  if (!isPreview && !likelyBotOrPrefetch) {
    response.cookies.set(dedupCookieName, "1", {
      httpOnly: true,
      secure: process.env.NODE_ENV === "production",
      sameSite: "lax",
      maxAge: 30,
      path: "/c",
    });
  }

  return response;
}
