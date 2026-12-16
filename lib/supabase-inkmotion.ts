export function getSupabaseAdminConfig() {
  const url = (process.env.SUPABASE_URL || process.env.NEXT_PUBLIC_SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const serviceKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || "").trim();
  return {
    url,
    serviceKey,
    configured: Boolean(url && serviceKey),
  };
}

export async function supabaseAdminRest<T = unknown>(
  path: string,
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  const { url, serviceKey, configured } = getSupabaseAdminConfig();
  if (!configured) {
    return {
      ok: false,
      status: 503,
      data: null,
      error: "SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing in environment variables.",
    };
  }

  const headers = new Headers(init.headers);
  headers.set("apikey", serviceKey);
  if (!serviceKey.startsWith("sb_secret_")) {
    headers.set("Authorization", `Bearer ${serviceKey}`);
  }
  if (init.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${url}/rest/v1/${path}`, {
    ...init,
    headers,
    cache: "no-store",
  });

  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }

  if (!res.ok) {
    const errMsg =
      typeof parsed === "object" && parsed && "message" in parsed
        ? String((parsed as { message: unknown }).message)
        : `Supabase REST HTTP ${res.status}`;
    return { ok: false, status: res.status, data: null, error: errMsg };
  }

  return { ok: true, status: res.status, data: parsed as T };
}

export async function supabaseAdminRpc<T = unknown>(
  fnName: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; status: number; data: T | null; error?: string }> {
  return supabaseAdminRest<T>(`rpc/${fnName}`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
