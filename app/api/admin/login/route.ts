import { NextRequest, NextResponse } from "next/server";
import {
  createSessionCookieValue,
  ADMIN_COOKIE_NAME,
  ADMIN_COOKIE_MAX_AGE_SECONDS,
  extractClientIp,
  isRateLimitedAsync,
  isValidSameOrigin,
  verifyPassword,
} from "../../../../lib/auth";

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
};

export async function POST(req: NextRequest) {
  if (!isValidSameOrigin(req)) {
    return NextResponse.json(
      { error: "Permintaan lintas situs ditolak." },
      { status: 403, headers: NO_STORE_HEADERS }
    );
  }

  const ip = extractClientIp(req);
  if (await isRateLimitedAsync(ip)) {
    return NextResponse.json(
      { error: "Terlalu banyak percobaan. Coba lagi dalam 15 menit." },
      { status: 429, headers: NO_STORE_HEADERS }
    );
  }

  const body = await req.json().catch(() => null);
  const password = body?.password;

  if (!password || typeof password !== "string" || password.length > 200) {
    return NextResponse.json(
      { error: "Password tidak valid." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (!verifyPassword(password)) {
    return NextResponse.json(
      { error: "Password salah." },
      { status: 401, headers: NO_STORE_HEADERS }
    );
  }

  let cookieValue: string;
  try {
    cookieValue = createSessionCookieValue();
  } catch (err) {
    console.error("Failed to create session cookie in POST /api/admin/login", err);
    return NextResponse.json(
      { error: "Konfigurasi sesi server belum siap." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }

  const res = NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
  res.cookies.set(ADMIN_COOKIE_NAME, cookieValue, {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax",
    maxAge: ADMIN_COOKIE_MAX_AGE_SECONDS,
    path: "/",
  });
  return res;
}
