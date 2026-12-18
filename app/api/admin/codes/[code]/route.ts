import { NextRequest, NextResponse } from "next/server";
import { isAdminLoggedIn, isValidSameOrigin } from "../../../../../lib/auth";
import {
  deleteCard,
  findCardCaseInsensitive,
  isReservedCardCode,
  resetCardTaps,
} from "../../../../../lib/kv";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
};
const CODE_PATTERN = /^[a-zA-Z0-9_-]{1,20}$/;

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  if (!isValidSameOrigin(req)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_STORE_HEADERS });
  }
  if (!(await isAdminLoggedIn())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const resolvedParams = await params;
  const code = resolvedParams.code?.trim();
  if (!code || !CODE_PATTERN.test(code) || isReservedCardCode(code)) {
    return NextResponse.json({ error: "Kode tidak valid." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  try {
    const existing = await findCardCaseInsensitive(code);
    const targetCode = existing ? existing.code : code;
    await deleteCard(targetCode);
    return NextResponse.json({ ok: true }, { headers: NO_STORE_HEADERS });
  } catch (err) {
    console.error("Failed to delete card in DELETE /api/admin/codes/[code]", err);
    return NextResponse.json(
      { error: "Layanan penyimpanan sementara tidak tersedia. Coba lagi." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ code: string }> }
) {
  if (!isValidSameOrigin(req)) {
    return NextResponse.json({ error: "Forbidden" }, { status: 403, headers: NO_STORE_HEADERS });
  }
  if (!(await isAdminLoggedIn())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const resolvedParams = await params;
  const code = resolvedParams.code?.trim();
  if (!code || !CODE_PATTERN.test(code) || isReservedCardCode(code)) {
    return NextResponse.json({ error: "Kode tidak valid." }, { status: 400, headers: NO_STORE_HEADERS });
  }

  try {
    const existing = await findCardCaseInsensitive(code);
    const targetCode = existing ? existing.code : code;
    await resetCardTaps(targetCode);
    return NextResponse.json(
      { ok: true, reset: true, tapCount: 0 },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Failed to reset card taps in POST /api/admin/codes/[code]", err);
    return NextResponse.json(
      { error: "Layanan penyimpanan sementara tidak tersedia. Coba lagi." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}
