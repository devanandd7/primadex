import { NextResponse } from "next/server";
import { requirePrimadexAdmin } from "@/lib/inkmotion-admin-auth";
import { getSupabaseAdminConfig, supabaseAdminRest } from "@/lib/supabase-inkmotion";

export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await requirePrimadexAdmin();
  if (!gate.authorized) return gate.response;

  if (!getSupabaseAdminConfig().configured) {
    return NextResponse.json({
      ok: true,
      configured: false,
      aiLogs: [],
      ledger: [],
      subscriptions: [],
    });
  }

  const [aiRes, ledgerRes, subsRes, profilesRes] = await Promise.all([
    supabaseAdminRest<Array<Record<string, unknown>>>(
      "ai_usage_logs?select=*&order=created_at.desc&limit=200"
    ),
    supabaseAdminRest<Array<Record<string, unknown>>>(
      "credit_ledger?select=*&order=created_at.desc&limit=200"
    ),
    supabaseAdminRest<Array<Record<string, unknown>>>(
      "subscriptions?select=*&order=updated_at.desc&limit=200"
    ),
    supabaseAdminRest<Array<{ id: string; email: string | null; full_name: string | null }>>(
      "user_profiles?select=id,email,full_name&limit=500"
    ),
  ]);

  const userMap = new Map<string, { email: string | null; full_name: string | null }>();
  for (const u of profilesRes.data || []) {
    userMap.set(u.id, { email: u.email, full_name: u.full_name });
  }

  const attachUser = (rows: Array<Record<string, unknown>> | null) =>
    (rows || []).map((r) => ({
      ...r,
      user: typeof r.user_id === "string" ? userMap.get(r.user_id) || null : null,
    }));

  return NextResponse.json({
    ok: true,
    configured: true,
    aiLogs: attachUser(aiRes.data),
    ledger: attachUser(ledgerRes.data),
    subscriptions: attachUser(subsRes.data),
  });
}
