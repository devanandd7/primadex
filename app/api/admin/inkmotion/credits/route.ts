import { NextResponse } from "next/server";
import { requirePrimadexAdmin } from "@/lib/inkmotion-admin-auth";
import { supabaseAdminRpc } from "@/lib/supabase-inkmotion";

export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  const gate = await requirePrimadexAdmin();
  if (!gate.authorized) return gate.response;

  const body = (await req.json().catch(() => null)) as {
    userId?: string;
    seconds?: number;
    amount?: number;
    description?: string;
    planTier?: string | null;
    subscriptionStatus?: string | null;
  } | null;

  const rawSeconds = typeof body?.seconds === "number" ? body.seconds : body?.amount;
  if (!body?.userId || typeof rawSeconds !== "number" || Number.isNaN(rawSeconds)) {
    return NextResponse.json({ error: "userId and numeric seconds are required" }, { status: 400 });
  }

  const seconds = Math.trunc(rawSeconds);
  const txType = seconds >= 0 ? "admin_grant" : "admin_deduct";
  const referenceId = `admin_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;

  const rpcRes = await supabaseAdminRpc<
    Array<{ ok: boolean; seconds_balance: number; duplicate: boolean }>
  >("grant_seconds", {
    p_user_id: body.userId,
    p_seconds: seconds,
    p_tx_type: txType,
    p_reference_id: referenceId,
    p_description: body.description?.trim() || `Admin adjustment (${seconds}s) by ${gate.email}`,
    p_plan_tier: body.planTier || null,
    p_sub_status: body.subscriptionStatus || null,
    p_expires_at: null,
    p_metadata: { admin_email: gate.email },
  });

  if (!rpcRes.ok) {
    return NextResponse.json({ error: rpcRes.error || "Failed adjusting video seconds" }, { status: 500 });
  }

  return NextResponse.json({ ok: true, result: rpcRes.data?.[0] || null });
}
