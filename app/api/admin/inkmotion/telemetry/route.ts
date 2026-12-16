import { NextResponse } from "next/server";
import { requirePrimadexAdmin } from "@/lib/inkmotion-admin-auth";
import { getInkMotionMongoClient, isInkMotionMongoConfigured } from "@/lib/mongodb-inkmotion";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const gate = await requirePrimadexAdmin();
  if (!gate.authorized) return gate.response;

  if (!isInkMotionMongoConfigured()) {
    return NextResponse.json({ ok: true, configured: false, logs: [] });
  }

  const { searchParams } = new URL(req.url);
  const month = (searchParams.get("month") || "").trim();
  const q = (searchParams.get("q") || "").trim().toLowerCase();

  try {
    const client = await getInkMotionMongoClient();
    if (!client) {
      return NextResponse.json({ ok: true, configured: false, logs: [] });
    }

    const db = client.db("inkmotion_analytics");
    const filter: Record<string, unknown> = {};
    if (month) filter.monthKey = month;

    let logs = await db
      .collection("monthly_logs")
      .find(filter)
      .sort({ syncedAtMs: -1 })
      .limit(200)
      .toArray();

    if (q) {
      logs = logs.filter((doc) => {
        const hay = JSON.stringify({
          id: doc._id,
          identity: doc.identity,
          device: doc.device,
          monthKey: doc.monthKey,
        }).toLowerCase();
        return hay.includes(q);
      });
    }

    return NextResponse.json({ ok: true, configured: true, logs });
  } catch (err) {
    return NextResponse.json(
      { ok: false, error: err instanceof Error ? err.message : "Failed loading MongoDB logs" },
      { status: 500 }
    );
  }
}
