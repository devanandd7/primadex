import { NextResponse } from "next/server";
import { requirePrimadexAdmin } from "@/lib/inkmotion-admin-auth";
import { getSupabaseAdminConfig, supabaseAdminRest } from "@/lib/supabase-inkmotion";

export const dynamic = "force-dynamic";

function maskApiKey(key: string): string {
  const clean = key.trim();
  if (clean.length <= 10) return "••••••••";
  return `${clean.slice(0, 7)}••••••${clean.slice(-4)}`;
}

export async function GET() {
  const gate = await requirePrimadexAdmin();
  if (!gate.authorized) return gate.response;

  if (!getSupabaseAdminConfig().configured) {
    return NextResponse.json({ ok: true, configured: false, keys: [] });
  }

  const res = await supabaseAdminRest<
    Array<{
      id: string;
      name: string;
      provider: string;
      api_key: string;
      is_active: boolean;
      created_by: string | null;
      last_used_at: string | null;
      created_at: string;
    }>
  >("inkmotion_api_keys?select=*&order=created_at.desc");

  if (!res.ok) {
    return NextResponse.json({ ok: false, error: res.error }, { status: res.status });
  }

  const keys = (res.data || []).map((k) => ({
    id: k.id,
    name: k.name,
    provider: k.provider,
    masked_key: maskApiKey(k.api_key || ""),
    is_active: k.is_active,
    created_by: k.created_by,
    last_used_at: k.last_used_at,
    created_at: k.created_at,
  }));

  return NextResponse.json({ ok: true, configured: true, keys });
}

export async function POST(req: Request) {
  const gate = await requirePrimadexAdmin();
  if (!gate.authorized) return gate.response;

  const body = (await req.json().catch(() => null)) as {
    action?: "create" | "activate" | "delete";
    id?: string;
    name?: string;
    apiKey?: string;
    activate?: boolean;
  } | null;

  if (!body?.action) {
    return NextResponse.json({ error: "action is required" }, { status: 400 });
  }

  if (body.action === "create") {
    const name = (body.name || "").trim();
    const apiKey = (body.apiKey || "").trim();
    if (!name || !apiKey) {
      return NextResponse.json({ error: "Key name and API key are required" }, { status: 400 });
    }
    const shouldActivate = body.activate !== false;
    if (shouldActivate) {
      await supabaseAdminRest("inkmotion_api_keys?provider=eq.deepseek", {
        method: "PATCH",
        body: JSON.stringify({ is_active: false }),
      });
    }
    const ins = await supabaseAdminRest("inkmotion_api_keys", {
      method: "POST",
      headers: { Prefer: "return=representation" },
      body: JSON.stringify({
        name,
        provider: "deepseek",
        api_key: apiKey,
        is_active: shouldActivate,
        created_by: gate.email,
      }),
    });
    if (!ins.ok) {
      return NextResponse.json({ error: ins.error || "Failed saving API key" }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === "activate" && body.id) {
    await supabaseAdminRest("inkmotion_api_keys?provider=eq.deepseek", {
      method: "PATCH",
      body: JSON.stringify({ is_active: false }),
    });
    const act = await supabaseAdminRest(
      `inkmotion_api_keys?id=eq.${encodeURIComponent(body.id)}`,
      {
        method: "PATCH",
        body: JSON.stringify({ is_active: true }),
      }
    );
    if (!act.ok) {
      return NextResponse.json({ error: act.error || "Failed activating key" }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  if (body.action === "delete" && body.id) {
    const del = await supabaseAdminRest(
      `inkmotion_api_keys?id=eq.${encodeURIComponent(body.id)}`,
      { method: "DELETE" }
    );
    if (!del.ok) {
      return NextResponse.json({ error: del.error || "Failed deleting key" }, { status: 500 });
    }
    return NextResponse.json({ ok: true });
  }

  return NextResponse.json({ error: "Invalid action" }, { status: 400 });
}
