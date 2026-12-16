import { NextResponse } from "next/server";
import { requirePrimadexAdmin } from "@/lib/inkmotion-admin-auth";
import { getSupabaseAdminConfig, supabaseAdminRest } from "@/lib/supabase-inkmotion";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const gate = await requirePrimadexAdmin();
  if (!gate.authorized) return gate.response;

  if (!getSupabaseAdminConfig().configured) {
    return NextResponse.json({ ok: true, configured: false, users: [] });
  }

  const { searchParams } = new URL(req.url);
  const q = (searchParams.get("q") || "").trim().toLowerCase();

  const [profilesRes, walletsRes, aiRes] = await Promise.all([
    supabaseAdminRest<Array<Record<string, unknown>>>(
      "user_profiles?select=*&order=last_login_at.desc&limit=500"
    ),
    supabaseAdminRest<Array<Record<string, unknown>>>("user_wallets?select=*&limit=500"),
    supabaseAdminRest<Array<{ user_id: string; status: string; total_tokens: number }>>(
      "ai_usage_logs?select=user_id,status,total_tokens&limit=5000"
    ),
  ]);

  if (!profilesRes.ok) {
    return NextResponse.json(
      { ok: false, error: profilesRes.error || "Failed loading user_profiles" },
      { status: profilesRes.status }
    );
  }

  const walletByUser = new Map<string, Record<string, unknown>>();
  for (const w of walletsRes.data || []) {
    if (typeof w.user_id === "string") walletByUser.set(w.user_id, w);
  }

  const usageByUser = new Map<string, { requests: number; tokens: number }>();
  for (const row of aiRes.data || []) {
    const prev = usageByUser.get(row.user_id) || { requests: 0, tokens: 0 };
    prev.requests += 1;
    prev.tokens += Number(row.total_tokens || 0);
    usageByUser.set(row.user_id, prev);
  }

  let users = (profilesRes.data || []).map((p) => {
    const uid = String(p.id || "");
    return {
      ...p,
      wallet: walletByUser.get(uid) || null,
      ai_stats: usageByUser.get(uid) || { requests: 0, tokens: 0 },
    };
  });

  if (q) {
    users = users.filter((u) => {
      const row = u as Record<string, unknown>;
      return (
        String(row.email || "").toLowerCase().includes(q) ||
        String(row.full_name || "").toLowerCase().includes(q) ||
        String(row.id || "").toLowerCase().includes(q) ||
        String(row.device_model || "").toLowerCase().includes(q)
      );
    });
  }

  return NextResponse.json({ ok: true, configured: true, users });
}
