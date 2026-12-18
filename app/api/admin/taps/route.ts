import { NextRequest, NextResponse } from "next/server";
import { isAdminLoggedIn } from "../../../../lib/auth";
import { getTapLogs, getTapVersion, listCards, TAP_LOG_LIMIT } from "../../../../lib/kv";

export const dynamic = "force-dynamic";
export const revalidate = 0;

const NO_STORE_HEADERS = {
  "Cache-Control": "no-store, no-cache, must-revalidate, proxy-revalidate, max-age=0",
  Pragma: "no-cache",
  Expires: "0",
};

export async function GET(req: NextRequest) {
  if (!(await isAdminLoggedIn())) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401, headers: NO_STORE_HEADERS });
  }

  const { searchParams } = new URL(req.url);
  const rawLimit = Number(searchParams.get("limit") ?? 100);
  const limit =
    Number.isFinite(rawLimit) && rawLimit > 0
      ? Math.min(Math.floor(rawLimit), TAP_LOG_LIMIT)
      : 100;
  const sinceVersion = searchParams.get("sinceVersion")?.trim() || "";
  const includeCards = searchParams.get("includeCards") === "1";

  try {
    const version = await getTapVersion();
    if (sinceVersion && sinceVersion === version) {
      return NextResponse.json(
        {
          unchanged: true,
          version,
          maxLogCap: TAP_LOG_LIMIT,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    if (includeCards) {
      const [logs, cards] = await Promise.all([getTapLogs(limit), listCards()]);
      return NextResponse.json(
        {
          unchanged: false,
          version,
          maxLogCap: TAP_LOG_LIMIT,
          logs,
          cards,
        },
        { headers: NO_STORE_HEADERS }
      );
    }

    const logs = await getTapLogs(limit);
    return NextResponse.json(
      {
        unchanged: false,
        version,
        maxLogCap: TAP_LOG_LIMIT,
        logs,
      },
      { headers: NO_STORE_HEADERS }
    );
  } catch (err) {
    console.error("Failed to fetch tap logs in GET /api/admin/taps", err);
    return NextResponse.json(
      { error: "Layanan penyimpanan sementara tidak tersedia. Coba lagi." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}
