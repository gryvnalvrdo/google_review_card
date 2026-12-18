import { NextRequest, NextResponse } from "next/server";
import { isAdminLoggedIn, isValidSameOrigin } from "../../../../lib/auth";
import {
  findCardCaseInsensitive,
  getTapVersion,
  isReservedCardCode,
  listCards,
  removeStokCode,
  resetCardTaps,
  setCard,
} from "../../../../lib/kv";
import { normalizeReviewUrl } from "../../../../lib/redirect";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
};

const MAX_CODE_LEN = 20;
const MAX_NAME_LEN = 100;
const MAX_URL_LEN = 2000;
const MAX_MONEY = 100_000_000;
const CODE_PATTERN = /^[a-zA-Z0-9_-]{3,20}$/;

export async function GET(req: NextRequest) {
  if (!(await isAdminLoggedIn())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }
  try {
    const sinceVersion = req.nextUrl.searchParams.get("sinceVersion")?.trim() || "";
    const version = await getTapVersion();
    if (sinceVersion && sinceVersion === version) {
      return NextResponse.json(
        { unchanged: true, version },
        { headers: NO_STORE_HEADERS }
      );
    }

    const cards = await listCards();
    return NextResponse.json(
      { unchanged: false, version, cards },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Failed to fetch cards in GET /api/admin/codes", err);
    return NextResponse.json(
      { error: "Layanan penyimpanan sementara tidak tersedia. Coba lagi." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(req: NextRequest) {
  if (!isValidSameOrigin(req)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_STORE_HEADERS });
  }
  if (!(await isAdminLoggedIn())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const body = await req.json().catch(() => null);
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  const storeName = typeof body?.storeName === "string" ? body.storeName.trim() : "";
  const rawGoogleReviewUrl = typeof body?.googleReviewUrl === "string" ? body.googleReviewUrl.trim() : "";
  const rawPrice = body?.price;
  const rawCost = body?.cost ?? body?.modal;
  const price =
    typeof rawPrice === "number" && Number.isFinite(rawPrice)
      ? Math.min(MAX_MONEY, Math.max(0, Math.round(rawPrice)))
      : 50000;
  const cost =
    typeof rawCost === "number" && Number.isFinite(rawCost)
      ? Math.min(MAX_MONEY, Math.max(0, Math.round(rawCost)))
      : 0;
  const explicitResetTap = Boolean(body?.resetTaps || body?.resetTap);
  const mode = body?.mode === "edit" || body?.allowOverwrite === true ? "edit" : "create";

  if (!code || !storeName || !rawGoogleReviewUrl) {
    return NextResponse.json(
      { error: "code, storeName, dan googleReviewUrl wajib diisi." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  if (code.length > MAX_CODE_LEN || !CODE_PATTERN.test(code) || isReservedCardCode(code)) {
    return NextResponse.json(
      { error: `Format kode hanya boleh huruf, angka, '-' atau '_' (3 s/d ${MAX_CODE_LEN} karakter).` },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  if (storeName.length > MAX_NAME_LEN) {
    return NextResponse.json(
      { error: `Nama toko terlalu panjang (maks ${MAX_NAME_LEN} karakter).` },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  if (rawGoogleReviewUrl.length > MAX_URL_LEN) {
    return NextResponse.json(
      { error: `URL terlalu panjang (maks ${MAX_URL_LEN} karakter).` },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  const normalizedUrl = normalizeReviewUrl(rawGoogleReviewUrl);
  if (!normalizedUrl) {
    return NextResponse.json(
      {
        error:
          "Link harus berupa link Google Review/Maps resmi atau link/profil Instagram resmi. Link lain ditolak demi keamanan.",
      },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const existing = await findCardCaseInsensitive(code);
    if (existing && mode === "create") {
      return NextResponse.json(
        {
          error: `Kode "${existing.code}" sudah terhubung ke toko "${existing.storeName}". Buka menu Daftar Kartu untuk mengeditnya.`,
          conflict: {
            code: existing.code,
            storeName: existing.storeName,
          },
        },
        { status: 409, headers: NO_STORE_HEADERS }
      );
    }

    const canonicalCode = existing ? existing.code : code;
    const now = new Date().toISOString();
    const existingNormalized = existing
      ? normalizeReviewUrl(existing.googleReviewUrl) || existing.googleReviewUrl.trim()
      : "";

    const isTargetChanged = Boolean(existing && existingNormalized !== normalizedUrl);
    const shouldReset = Boolean(explicitResetTap || isTargetChanged);

    if (shouldReset) {
      await resetCardTaps(canonicalCode);
    }

    await setCard({
      code: canonicalCode,
      storeName,
      googleReviewUrl: normalizedUrl,
      price,
      cost,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
    });

    await removeStokCode(canonicalCode);

    return NextResponse.json(
      {
        ok: true,
        code: canonicalCode,
        tapsReset: shouldReset,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Failed to save card in POST /api/admin/codes", err);
    return NextResponse.json(
      { error: "Layanan penyimpanan sementara tidak tersedia. Coba lagi." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}
