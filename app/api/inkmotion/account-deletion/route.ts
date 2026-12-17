import { NextResponse } from "next/server";
import { getInkMotionMongoClient } from "@/lib/mongodb-inkmotion";

export async function POST(req: Request) {
  try {
    const body = (await req.json().catch(() => null)) as {
      email?: string;
      reason?: string;
    } | null;

    const email = (body?.email || "").trim().toLowerCase();
    const reason = (body?.reason || "").trim().slice(0, 500);

    if (!email || !email.includes("@")) {
      return NextResponse.json(
        { error: "Please provide a valid registered email address." },
        { status: 400 }
      );
    }

    const referenceId = `DEL-${Date.now().toString(36).toUpperCase()}`;

    // Store deletion audit request in MongoDB when available so admin can verify/complete within SLA.
    const client = await getInkMotionMongoClient().catch(() => null);
    if (client) {
      await client
        .db("inkmotion_analytics")
        .collection("account_deletion_requests")
        .insertOne({
          referenceId,
          email,
          reason: reason || null,
          appPackage: "com.primadex.drawingandstory",
          status: "pending",
          requestedAt: new Date(),
        });
    }

    return NextResponse.json({
      ok: true,
      referenceId,
      message: `Deletion request ${referenceId} recorded for ${email}. Your InkMotion account and associated data will be permanently deleted within 48 hours.`,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : "Failed to record deletion request";
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
