import { NextResponse } from "next/server";
import { requirePrimadexAdmin } from "@/lib/inkmotion-admin-auth";
import { getSupabaseAdminConfig, supabaseAdminRest } from "@/lib/supabase-inkmotion";

export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await requirePrimadexAdmin();
  if (!gate.authorized) return gate.response;

  if (!getSupabaseAdminConfig().configured) {
    return NextResponse.json({ ok: true, configured: false, config: {} });
  }

  const res = await supabaseAdminRest<Array<{ key: string; value: unknown; updated_at: string }>>(
    "inkmotion_app_config?select=key,value,updated_at"
  );
  if (!res.ok) {
    return NextResponse.json({ ok: false, error: res.error }, { status: res.status });
  }

  const map: Record<string, unknown> = {};
  for (const row of res.data || []) {
    map[row.key] = row.value;
  }
  return NextResponse.json({ ok: true, configured: true, config: map });
}

export async function POST(req: Request) {
  const gate = await requirePrimadexAdmin();
  if (!gate.authorized) return gate.response;

  const body = (await req.json().catch(() => null)) as {
    key?: string;
    value?: Record<string, unknown>;
  } | null;
  if (!body?.key || !body?.value) {
    return NextResponse.json({ error: "key and value are required" }, { status: 400 });
  }

  const res = await supabaseAdminRest("inkmotion_app_config?on_conflict=key", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates,return=representation" },
    body: JSON.stringify({
      key: body.key,
      value: body.value,
      updated_at: new Date().toISOString(),
    }),
  });

  if (!res.ok) {
    return NextResponse.json({ ok: false, error: res.error }, { status: res.status });
  }
  return NextResponse.json({ ok: true, updated: res.data });
}
