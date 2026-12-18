import { NextResponse } from "next/server";
import { isAdminLoggedIn } from "../../../../lib/auth";
import { getTapLogs, listCards, listStokCodes, TAP_LOG_LIMIT } from "../../../../lib/kv";

export const dynamic = "force-dynamic";
export const revalidate = 0;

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
    const [cards, stockCodes, tapLogs] = await Promise.all([
      listCards(),
      listStokCodes(),
      getTapLogs(TAP_LOG_LIMIT),
    ]);

    const now = new Date();
    const ymd = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(
      now.getDate()
    ).padStart(2, "0")}`;
    const fileName = `review-card-backup-${ymd}.json`;

    const payload = JSON.stringify(
      {
        exportedAt: now.toISOString(),
        cardCount: cards.length,
        stockCount: stockCodes.length,
        tapLogCount: tapLogs.length,
        cards,
        stockCodes,
        tapLogs,
      },
      null,
      2
    );

    return new NextResponse(payload, {
      status: 200,
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "Content-Disposition": `attachment; filename="${fileName}"`,
        ...NO_STORE_HEADERS,
      },
    });
  } catch (err) {
    console.error("Failed to generate backup in GET /api/admin/backup", err);
    return NextResponse.json(
      { error: "Layanan penyimpanan sementara tidak tersedia. Coba lagi." },
      { status: 503, headers: NO_STORE_HEADERS }
    );
  }
}
