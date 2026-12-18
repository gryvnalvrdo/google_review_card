import { NextRequest, NextResponse } from "next/server";
import { isAdminLoggedIn, isValidSameOrigin } from "../../../../lib/auth";
import {
  addStokCodes,
  clearStok,
  isReservedCardCode,
  listActiveCardCodes,
  listStokCodes,
  removeStokCode,
} from "../../../../lib/kv";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const MAX_BATCH = 200;
const CODE_PATTERN = /^[a-zA-Z0-9_-]{3,20}$/;
const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
};

export async function GET() {
  if (!(await isAdminLoggedIn())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }
  try {
    const codes = await listStokCodes();
    return NextResponse.json({ codes, count: codes.length }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error("Failed to list stock codes in GET /api/admin/stock", err);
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
  const codes: unknown = body?.codes;

  if (!Array.isArray(codes) || codes.length === 0) {
    return NextResponse.json(
      { error: "Field 'codes' harus array tidak kosong." },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }
  if (codes.length > MAX_BATCH) {
    return NextResponse.json(
      { error: `Maksimal ${MAX_BATCH} kode per batch.` },
      { status: 400, headers: NO_STORE_HEADERS }
    );
  }

  try {
    const activeCodes = await listActiveCardCodes();
    const activeSet = new Set(activeCodes.map((c) => c.toLowerCase()));

    const seenLower = new Set<string>();
    const sanitized: string[] = [];
    for (const item of codes) {
      if (typeof item !== "string") continue;
      const trimmed = item.trim();
      const lower = trimmed.toLowerCase();
      if (!CODE_PATTERN.test(trimmed) || isReservedCardCode(trimmed)) continue;
      if (activeSet.has(lower) || seenLower.has(lower)) continue;
      seenLower.add(lower);
      sanitized.push(trimmed);
    }

    if (sanitized.length === 0) {
      return NextResponse.json(
        { error: "Tidak ada kode stok baru yang valid atau semua kode sudah aktif." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    await addStokCodes(sanitized);
    return NextResponse.json({ ok: true, saved: sanitized.length }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error("Failed to add stock codes in POST /api/admin/stock", err);
    return NextResponse.json(
      { error: "Layanan penyimpanan sementara tidak tersedia. Coba lagi." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}

export async function DELETE(req: NextRequest) {
  if (!isValidSameOrigin(req)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_STORE_HEADERS });
  }
  if (!(await isAdminLoggedIn())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }

  try {
    if (req.nextUrl.searchParams.get("all") === "1") {
      await clearStok();
      return NextResponse.json({ ok: true, cleared: true }, { headers: NO_STORE_HEADERS });
    }

    const code = req.nextUrl.searchParams.get("code")?.trim();
    if (!code) {
      return NextResponse.json(
        { error: "Query param 'code' wajib diisi." },
        { status: 400, headers: NO_STORE_HEADERS }
      );
    }

    await removeStokCode(code);
    return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error("Failed to delete stock code in DELETE /api/admin/stock", err);
    return NextResponse.json(
      { error: "Layanan penyimpanan sementara tidak tersedia. Coba lagi." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}
