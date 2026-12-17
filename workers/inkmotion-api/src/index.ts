/// <reference types="@cloudflare/workers-types" />

export interface Env {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  DEEPSEEK_API_KEY?: string;
  REVENUECAT_WEBHOOK_AUTH?: string;
  REVENUECAT_SECRET_API_KEY?: string;
  DEEPSEEK_BASE_URL?: string;
  DEEPSEEK_MODEL_OVERRIDE?: string;
  DEFAULT_WELCOME_SECONDS?: string;
  MAX_TOKENS_CAP?: string;
}

interface SupabaseAuthUser {
  id: string;
  email?: string;
  phone?: string;
  app_metadata?: { provider?: string };
  user_metadata?: {
    full_name?: string;
    name?: string;
    avatar_url?: string;
    picture?: string;
  };
}

export interface PlanOption {
  id: string;
  name: string;
  display_duration: string;
  price_inr: number;
  seconds: number;
  badge: string;
}

interface PricingConfig {
  welcome_bonus_seconds: number;
  min_video_charge_seconds: number;
  chat_charge_seconds: number;
  deepseek_enabled: boolean;
  admin_emails: string[];
  plans: PlanOption[];
}

const DEFAULT_PRICING: PricingConfig = {
  welcome_bonus_seconds: 0,
  min_video_charge_seconds: 60,
  chat_charge_seconds: 15,
  deepseek_enabled: true,
  admin_emails: ["primadex.online@gmail.com"],
  plans: [
    {
      id: "inkmotion_pack_15m",
      name: "Starter 15 Min",
      display_duration: "15 Minutes",
      price_inr: 49,
      seconds: 900,
      badge: "STARTER",
    },
    {
      id: "inkmotion_pack_35m",
      name: "Creator 35 Min",
      display_duration: "35 Minutes",
      price_inr: 99,
      seconds: 2100,
      badge: "POPULAR",
    },
    {
      id: "inkmotion_pack_60m",
      name: "Pro 1 Hour",
      display_duration: "1 Hour",
      price_inr: 149,
      seconds: 3600,
      badge: "BEST VALUE",
    },
  ],
};

const CORS_HEADERS: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type, Authorization, X-Client-Version",
};

function json(data: unknown, status = 200): Response {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "Content-Type": "application/json",
      ...CORS_HEADERS,
    },
  });
}

function cleanBaseUrl(url: string): string {
  return url.replace(/\/+$/, "");
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function isUuid(value: unknown): value is string {
  return typeof value === "string" && UUID_REGEX.test(value.trim());
}

function normalizeProductId(rawId: string): string {
  return rawId.split(":")[0].trim();
}

function resolvePlanDetails(
  rawProductId: string,
  pricing: PricingConfig
): { seconds: number; planTier: string } | null {
  const baseId = normalizeProductId(rawProductId);
  if (!baseId) return null;

  const matched = pricing.plans.find((p) => p.id === baseId || normalizeProductId(p.id) === baseId);
  if (matched) {
    return { seconds: matched.seconds, planTier: matched.id };
  }

  const lower = baseId.toLowerCase();
  if (lower.includes("60m") || lower.includes("1h") || lower.includes("pro")) {
    return { seconds: 3600, planTier: "inkmotion_pack_60m" };
  }
  if (lower.includes("35m") || lower.includes("creator")) {
    return { seconds: 2100, planTier: "inkmotion_pack_35m" };
  }
  if (lower.includes("15m") || lower.includes("starter")) {
    return { seconds: 900, planTier: "inkmotion_pack_15m" };
  }
  return null;
}

function extractUuidFromEvent(event: Record<string, unknown>): string | null {
  const candidates: unknown[] = [
    event.app_user_id,
    event.original_app_user_id,
    ...(Array.isArray(event.aliases) ? event.aliases : []),
    ...(Array.isArray(event.transferred_to) ? event.transferred_to : []),
  ];
  for (const c of candidates) {
    if (isUuid(c)) return c.trim();
  }
  return null;
}

async function verifySupabaseUser(req: Request, env: Env): Promise<SupabaseAuthUser | null> {
  const authHeader = req.headers.get("Authorization") || "";
  if (!authHeader.startsWith("Bearer ")) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  const baseUrl = cleanBaseUrl(env.SUPABASE_URL);
  const res = await fetch(`${baseUrl}/auth/v1/user`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${token}`,
      apikey: env.SUPABASE_ANON_KEY,
    },
  });

  if (!res.ok) return null;
  const user = (await res.json()) as SupabaseAuthUser;
  return user?.id ? user : null;
}

async function supabaseRest<T = unknown>(
  env: Env,
  path: string,
  init: RequestInit = {}
): Promise<{ ok: boolean; status: number; data: T }> {
  const baseUrl = cleanBaseUrl(env.SUPABASE_URL);
  const headers = new Headers(init.headers);
  headers.set("apikey", env.SUPABASE_SERVICE_ROLE_KEY);
  if (!env.SUPABASE_SERVICE_ROLE_KEY.startsWith("sb_secret_")) {
    headers.set("Authorization", `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`);
  }
  if (!headers.has("Content-Type") && init.body) {
    headers.set("Content-Type", "application/json");
  }

  const res = await fetch(`${baseUrl}/rest/v1/${path}`, {
    ...init,
    headers,
  });

  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  return { ok: res.ok, status: res.status, data: parsed as T };
}

async function supabaseRpc<T = unknown>(
  env: Env,
  fnName: string,
  payload: Record<string, unknown>
): Promise<{ ok: boolean; status: number; data: T }> {
  return supabaseRest<T>(env, `rpc/${fnName}`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

async function getPricingConfig(env: Env): Promise<PricingConfig> {
  const res = await supabaseRest<Array<{ key: string; value: Partial<PricingConfig> }>>(
    env,
    "inkmotion_app_config?key=eq.pricing&select=key,value"
  );
  if (res.ok && Array.isArray(res.data) && res.data[0]?.value) {
    const val = res.data[0].value;
    return {
      ...DEFAULT_PRICING,
      ...val,
      admin_emails: Array.isArray(val.admin_emails) ? val.admin_emails : DEFAULT_PRICING.admin_emails,
      plans: Array.isArray(val.plans) && val.plans.length > 0 ? val.plans : DEFAULT_PRICING.plans,
    };
  }
  return DEFAULT_PRICING;
}

async function getAppReleaseConfig(env: Env): Promise<Record<string, unknown>> {
  const res = await supabaseRest<Array<{ key: string; value: Record<string, unknown> }>>(
    env,
    "inkmotion_app_config?key=eq.app_release&select=key,value"
  );
  if (res.ok && Array.isArray(res.data) && res.data[0]?.value) {
    return res.data[0].value;
  }
  return {};
}

function isAdminUser(user: SupabaseAuthUser, pricing: PricingConfig): boolean {
  const email = (user.email || "").trim().toLowerCase();
  if (!email) return false;
  return pricing.admin_emails.some((e) => e.trim().toLowerCase() === email);
}

async function resolveActiveDeepSeekKey(env: Env): Promise<{ key: string; keyId: string | null }> {
  const res = await supabaseRest<Array<{ id: string; api_key: string }>>(
    env,
    "inkmotion_api_keys?provider=eq.deepseek&is_active=eq.true&order=created_at.desc&limit=1&select=id,api_key"
  );
  if (res.ok && Array.isArray(res.data) && res.data[0]?.api_key) {
    return { key: res.data[0].api_key.trim(), keyId: res.data[0].id };
  }
  return { key: (env.DEEPSEEK_API_KEY || "").trim(), keyId: null };
}

function parseVideoSeconds(preset: string | null, explicitSeconds: unknown): number {
  if (typeof explicitSeconds === "number" && Number.isFinite(explicitSeconds) && explicitSeconds > 0) {
    return Math.round(explicitSeconds);
  }
  if (!preset) return 60;
  const p = preset.trim().toLowerCase();
  if (p.endsWith("s")) {
    const n = Number(p.slice(0, -1));
    return Number.isFinite(n) && n > 0 ? Math.round(n) : 60;
  }
  if (p.endsWith("m")) {
    const n = Number(p.slice(0, -1));
    return Number.isFinite(n) && n > 0 ? Math.round(n * 60) : 60;
  }
  return 60;
}

async function ensureUserProfileAndWallet(
  env: Env,
  user: SupabaseAuthUser,
  body: Record<string, unknown> = {}
) {
  const fullName =
    (typeof body.full_name === "string" && body.full_name.trim()) ||
    user.user_metadata?.full_name ||
    user.user_metadata?.name ||
    null;

  const avatarUrl =
    (typeof body.avatar_url === "string" && body.avatar_url.trim()) ||
    user.user_metadata?.avatar_url ||
    user.user_metadata?.picture ||
    null;

  const authProvider =
    (typeof body.auth_provider === "string" && body.auth_provider.trim()) ||
    user.app_metadata?.provider ||
    "email";

  const profilePayload = {
    id: user.id,
    email: user.email ?? null,
    full_name: fullName,
    avatar_url: avatarUrl,
    phone_number:
      (typeof body.phone_number === "string" && body.phone_number.trim()) || user.phone || null,
    auth_provider: authProvider,
    install_id: typeof body.install_id === "string" ? body.install_id : null,
    device_model: typeof body.device_model === "string" ? body.device_model : null,
    android_version: typeof body.android_version === "string" ? body.android_version : null,
    app_version_name: typeof body.app_version_name === "string" ? body.app_version_name : null,
    platform: "android",
    last_login_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  };

  const profileRes = await supabaseRest<Array<Record<string, unknown>>>(
    env,
    "user_profiles?on_conflict=id",
    {
      method: "POST",
      headers: {
        Prefer: "resolution=merge-duplicates,return=representation",
      },
      body: JSON.stringify(profilePayload),
    }
  );

  const walletCheck = await supabaseRest<Array<Record<string, unknown>>>(
    env,
    `user_wallets?user_id=eq.${encodeURIComponent(user.id)}&select=*`
  );

  let wallet = Array.isArray(walletCheck.data) ? walletCheck.data[0] : null;
  if (!wallet) {
    const pricing = await getPricingConfig(env);
    const welcome = Number(env.DEFAULT_WELCOME_SECONDS ?? pricing.welcome_bonus_seconds ?? 0);
    if (welcome > 0) {
      await supabaseRpc(env, "grant_seconds", {
        p_user_id: user.id,
        p_seconds: welcome,
        p_tx_type: "signup_bonus",
        p_reference_id: `signup_${user.id}`,
        p_description: "Welcome bonus seconds on InkMotion sign-up",
      });
    } else {
      await supabaseRest(env, "user_wallets?on_conflict=user_id", {
        method: "POST",
        headers: { Prefer: "resolution=merge-duplicates" },
        body: JSON.stringify({
          user_id: user.id,
          seconds_balance: 0,
          revenuecat_app_user_id: user.id,
        }),
      });
    }
    const refreshed = await supabaseRest<Array<Record<string, unknown>>>(
      env,
      `user_wallets?user_id=eq.${encodeURIComponent(user.id)}&select=*`
    );
    wallet = Array.isArray(refreshed.data) ? refreshed.data[0] : null;
  }

  return {
    profile: Array.isArray(profileRes.data) ? profileRes.data[0] : profilePayload,
    wallet,
  };
}

async function handleUserSync(req: Request, env: Env): Promise<Response> {
  const user = await verifySupabaseUser(req, env);
  if (!user) return json({ error: "Unauthorized: invalid Supabase token" }, 401);

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const [{ profile, wallet }, pricing] = await Promise.all([
    ensureUserProfileAndWallet(env, user, body),
    getPricingConfig(env),
  ]);
  const isAdmin = isAdminUser(user, pricing);

  return json({
    ok: true,
    user: { id: user.id, email: user.email, is_admin: isAdmin },
    profile,
    wallet,
    pricing,
  });
}

async function handleWalletBalance(req: Request, env: Env): Promise<Response> {
  const user = await verifySupabaseUser(req, env);
  if (!user) return json({ error: "Unauthorized: invalid Supabase token" }, 401);

  const [{ wallet }, ledgerRes, pricing, appRelease] = await Promise.all([
    ensureUserProfileAndWallet(env, user),
    supabaseRest<Array<Record<string, unknown>>>(
      env,
      `credit_ledger?user_id=eq.${encodeURIComponent(user.id)}&order=created_at.desc&limit=20`
    ),
    getPricingConfig(env),
    getAppReleaseConfig(env),
  ]);

  const isAdmin = isAdminUser(user, pricing);

  return json({
    ok: true,
    is_admin: isAdmin,
    wallet,
    recent_ledger: Array.isArray(ledgerRes.data) ? ledgerRes.data : [],
    config: {
      pricing,
      app_release: appRelease,
    },
  });
}

async function handleAiGenerate(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const user = await verifySupabaseUser(req, env);
  if (!user) return json({ error: "Unauthorized: invalid Supabase token" }, 401);

  const pricing = await getPricingConfig(env);
  const isAdmin = isAdminUser(user, pricing);

  if (!pricing.deepseek_enabled && !isAdmin) {
    return json({ error: "Cloud AI generation is temporarily paused by admin" }, 503);
  }

  const { key: activeDeepSeekKey, keyId } = await resolveActiveDeepSeekKey(env);
  if (!activeDeepSeekKey) {
    return json({ error: "No active DeepSeek API key configured by admin" }, 500);
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
    return json({ error: "Missing messages array" }, 400);
  }

  const requestedModel = typeof body.model === "string" ? body.model : "deepseek-flash";
  const upstreamModel = env.DEEPSEEK_MODEL_OVERRIDE?.trim() || requestedModel;
  const actionType = typeof body.action_type === "string" ? body.action_type : "story";
  const durationPreset = typeof body.duration_preset === "string" ? body.duration_preset : null;
  const rawVideoSeconds = parseVideoSeconds(durationPreset, body.video_seconds);
  const requestId =
    (typeof body.request_id === "string" && body.request_id.trim()) || crypto.randomUUID();
  const isChapterFollowUp = actionType === "video_chapter";

  // Enforce minimum 60s charge on all video generations (anti-Shorts drain rule)
  const chargeSeconds =
    actionType === "chat"
      ? Math.max(1, pricing.chat_charge_seconds)
      : Math.max(pricing.min_video_charge_seconds || 60, rawVideoSeconds);

  let currentBalance = 0;

  if (!isAdmin) {
    if (isChapterFollowUp) {
      // Verify an open pending reservation exists for this generation_id within last 10 minutes
      const existingRes = await supabaseRest<
        Array<{
          id: string;
          status: string;
          created_at: string;
          seconds_reserved: number;
          prompt_tokens: number;
          completion_tokens: number;
          estimated_cost_usd: number;
        }>
      >(
        env,
        `ai_usage_logs?request_id=eq.${encodeURIComponent(requestId)}&user_id=eq.${encodeURIComponent(user.id)}&select=id,status,created_at,seconds_reserved,prompt_tokens,completion_tokens,estimated_cost_usd`
      );
      const job = Array.isArray(existingRes.data) ? existingRes.data[0] : null;
      if (!job || job.status !== "pending") {
        return json(
          { error: "Video session expired or already settled. Start a new video generation." },
          402
        );
      }
      const ageMs = Date.now() - new Date(job.created_at).getTime();
      if (ageMs > 10 * 60 * 1000) {
        return json({ error: "Video generation session timed out." }, 408);
      }
    } else {
      const reserveRes = await supabaseRpc<
        Array<{ ok: boolean; message: string; seconds_balance: number; reserved_seconds: number }>
      >(env, "reserve_seconds", {
        p_user_id: user.id,
        p_seconds: chargeSeconds,
        p_request_id: requestId,
        p_model: requestedModel,
        p_action_type: actionType,
        p_duration_preset: durationPreset,
        p_video_seconds: rawVideoSeconds,
      });

      const reserveRow = Array.isArray(reserveRes.data) ? reserveRes.data[0] : null;
      if (!reserveRes.ok || !reserveRow) {
        return json({ error: "Failed to reserve video seconds", detail: reserveRes.data }, 500);
      }
      currentBalance = reserveRow.seconds_balance;
      if (!reserveRow.ok) {
        return json(
          {
            error: `Subscription required: need ${chargeSeconds}s (${Math.ceil(chargeSeconds / 60)} min) for Cloud DeepSeek. Buy a pack or use free offline Gemma 4 E2B.`,
            code: "subscription_required",
            seconds_balance: reserveRow.seconds_balance,
            required_seconds: chargeSeconds,
          },
          402
        );
      }
    }
  }

  const startedAt = Date.now();
  const hardCap = Math.max(1000, Number(env.MAX_TOKENS_CAP || 10000));
  const requestedTokens = typeof body.max_tokens === "number" ? body.max_tokens : 4500;
  const cappedTokens = Math.min(Math.max(64, Math.trunc(requestedTokens)), hardCap);
  const deepseekPayload: Record<string, unknown> = {
    model: upstreamModel,
    messages: body.messages,
    temperature: typeof body.temperature === "number" ? body.temperature : 0.5,
    max_tokens: cappedTokens,
    stream: false,
  };
  if (typeof body.reasoning_effort === "string") {
    deepseekPayload.reasoning_effort = body.reasoning_effort;
  }

  const deepseekBase = cleanBaseUrl(env.DEEPSEEK_BASE_URL || "https://api.deepseek.com");
  try {
    const aiRes = await fetch(`${deepseekBase}/v1/chat/completions`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${activeDeepSeekKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(deepseekPayload),
    });

    if (keyId) {
      ctx.waitUntil(
        supabaseRest(env, `inkmotion_api_keys?id=eq.${encodeURIComponent(keyId)}`, {
          method: "PATCH",
          body: JSON.stringify({ last_used_at: new Date().toISOString() }),
        })
      );
    }

    const latencyMs = Date.now() - startedAt;
    const rawText = await aiRes.text();
    let aiJson: Record<string, unknown> = {};
    try {
      aiJson = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
    } catch {
      aiJson = { raw: rawText };
    }

    if (!aiRes.ok) {
      const errMsg = `DeepSeek HTTP ${aiRes.status}: ${rawText.slice(0, 400)}`;
      if (!isAdmin && actionType !== "video_outline" && !isChapterFollowUp) {
        await supabaseRpc(env, "settle_seconds", {
          p_user_id: user.id,
          p_request_id: requestId,
          p_actual_seconds: 0,
          p_prompt_tokens: 0,
          p_completion_tokens: 0,
          p_cost_usd: 0,
          p_latency_ms: latencyMs,
          p_status: "failed",
          p_error: errMsg,
        });
      }
      return json({ error: errMsg }, aiRes.status);
    }

    const usage = (aiJson.usage ?? {}) as {
      prompt_tokens?: number;
      completion_tokens?: number;
      total_tokens?: number;
    };
    const promptTokens = Number(usage.prompt_tokens ?? 0);
    const completionTokens = Number(usage.completion_tokens ?? 0);
    const totalTokens = Number(usage.total_tokens ?? promptTokens + completionTokens);
    const estimatedCostUsd = Number(
      ((promptTokens / 1_000_000) * 0.27 + (completionTokens / 1_000_000) * 1.1).toFixed(6)
    );

    if (isAdmin) {
      // Log admin usage with 0s charged
      const adminReqId = `${requestId}_${crypto.randomUUID().slice(0, 8)}`;
      ctx.waitUntil(
        supabaseRest(env, "ai_usage_logs", {
          method: "POST",
          body: JSON.stringify({
            user_id: user.id,
            request_id: adminReqId,
            model: requestedModel,
            action_type: actionType,
            duration_preset: durationPreset,
            video_seconds: rawVideoSeconds,
            prompt_tokens: promptTokens,
            completion_tokens: completionTokens,
            total_tokens: totalTokens,
            estimated_cost_usd: estimatedCostUsd,
            seconds_reserved: 0,
            seconds_charged: 0,
            is_admin_bypass: true,
            latency_ms: latencyMs,
            status: "success",
            settled_at: new Date().toISOString(),
          }),
        })
      );
      return json({
        ...aiJson,
        inkmotion_meta: {
          request_id: requestId,
          is_admin: true,
          seconds_charged: 0,
          seconds_balance: 999999,
          latency_ms: latencyMs,
        },
      });
    }

    if (actionType === "video_outline" || isChapterFollowUp) {
      // Accumulate token usage & cost onto the pending video job row
      const curRes = await supabaseRest<
        Array<{
          prompt_tokens: number;
          completion_tokens: number;
          estimated_cost_usd: number;
          latency_ms: number;
        }>
      >(
        env,
        `ai_usage_logs?request_id=eq.${encodeURIComponent(requestId)}&user_id=eq.${encodeURIComponent(user.id)}&select=prompt_tokens,completion_tokens,estimated_cost_usd,latency_ms`
      );
      const cur = Array.isArray(curRes.data) ? curRes.data[0] : null;
      if (cur) {
        const nextIn = Number(cur.prompt_tokens || 0) + promptTokens;
        const nextOut = Number(cur.completion_tokens || 0) + completionTokens;
        const nextCost = Number((Number(cur.estimated_cost_usd || 0) + estimatedCostUsd).toFixed(6));
        const nextLatency = Number(cur.latency_ms || 0) + latencyMs;
        await supabaseRest(
          env,
          `ai_usage_logs?request_id=eq.${encodeURIComponent(requestId)}&user_id=eq.${encodeURIComponent(user.id)}`,
          {
            method: "PATCH",
            body: JSON.stringify({
              prompt_tokens: nextIn,
              completion_tokens: nextOut,
              total_tokens: nextIn + nextOut,
              estimated_cost_usd: nextCost,
              latency_ms: nextLatency,
            }),
          }
        );
      }

      const wRes = await supabaseRest<Array<{ seconds_balance: number }>>(
        env,
        `user_wallets?user_id=eq.${encodeURIComponent(user.id)}&select=seconds_balance`
      );
      const bal = Array.isArray(wRes.data) && wRes.data[0] ? wRes.data[0].seconds_balance : currentBalance;

      return json({
        ...aiJson,
        inkmotion_meta: {
          request_id: requestId,
          is_admin: false,
          seconds_charged: chargeSeconds,
          seconds_balance: bal,
          latency_ms: latencyMs,
        },
      });
    }

    // Single-shot generation ("story" or "chat"): settle immediately
    const settleRes = await supabaseRpc<
      Array<{ ok: boolean; seconds_balance: number; seconds_charged: number }>
    >(env, "settle_seconds", {
      p_user_id: user.id,
      p_request_id: requestId,
      p_actual_seconds: chargeSeconds,
      p_prompt_tokens: promptTokens,
      p_completion_tokens: completionTokens,
      p_cost_usd: estimatedCostUsd,
      p_latency_ms: latencyMs,
      p_status: "success",
      p_error: null,
    });

    const settleRow = Array.isArray(settleRes.data) ? settleRes.data[0] : null;
    return json({
      ...aiJson,
      inkmotion_meta: {
        request_id: requestId,
        is_admin: false,
        seconds_charged: settleRow?.seconds_charged ?? chargeSeconds,
        seconds_balance: settleRow?.seconds_balance ?? currentBalance,
        latency_ms: latencyMs,
      },
    });
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const message = err instanceof Error ? err.message : "Upstream DeepSeek error";
    if (!isAdmin && actionType !== "video_outline" && !isChapterFollowUp) {
      await supabaseRpc(env, "settle_seconds", {
        p_user_id: user.id,
        p_request_id: requestId,
        p_actual_seconds: 0,
        p_prompt_tokens: 0,
        p_completion_tokens: 0,
        p_cost_usd: 0,
        p_latency_ms: latencyMs,
        p_status: "failed",
        p_error: message,
      });
    }
    return json({ error: message }, 502);
  }
}

async function handleAiSettle(req: Request, env: Env): Promise<Response> {
  const user = await verifySupabaseUser(req, env);
  if (!user) return json({ error: "Unauthorized: invalid Supabase token" }, 401);

  const pricing = await getPricingConfig(env);
  if (isAdminUser(user, pricing)) {
    return json({ ok: true, is_admin: true, seconds_balance: 999999, seconds_charged: 0 });
  }

  const body = (await req.json().catch(() => null)) as {
    request_id?: string;
    status?: string;
    error?: string | null;
  } | null;
  if (!body?.request_id) {
    return json({ error: "Missing request_id" }, 400);
  }

  const curRes = await supabaseRest<
    Array<{
      seconds_reserved: number;
      prompt_tokens: number;
      completion_tokens: number;
      estimated_cost_usd: number;
      latency_ms: number;
    }>
  >(
    env,
    `ai_usage_logs?request_id=eq.${encodeURIComponent(body.request_id)}&user_id=eq.${encodeURIComponent(user.id)}&select=seconds_reserved,prompt_tokens,completion_tokens,estimated_cost_usd,latency_ms`
  );
  const cur = Array.isArray(curRes.data) ? curRes.data[0] : null;
  if (!cur) {
    return json({ ok: false, error: "Reservation not found" }, 404);
  }

  const status = body.status === "failed" ? "failed" : "success";
  const actualSeconds = status === "failed" ? 0 : Math.max(60, Number(cur.seconds_reserved || 60));

  const settleRes = await supabaseRpc<
    Array<{ ok: boolean; seconds_balance: number; seconds_charged: number }>
  >(env, "settle_seconds", {
    p_user_id: user.id,
    p_request_id: body.request_id,
    p_actual_seconds: actualSeconds,
    p_prompt_tokens: Number(cur.prompt_tokens || 0),
    p_completion_tokens: Number(cur.completion_tokens || 0),
    p_cost_usd: Number(cur.estimated_cost_usd || 0),
    p_latency_ms: Number(cur.latency_ms || 0),
    p_status: status,
    p_error: body.error ?? null,
  });

  const row = Array.isArray(settleRes.data) ? settleRes.data[0] : null;
  return json({
    ok: true,
    seconds_balance: row?.seconds_balance ?? 0,
    seconds_charged: row?.seconds_charged ?? actualSeconds,
  });
}

async function handleRevenueCatWebhook(req: Request, env: Env): Promise<Response> {
  if (env.REVENUECAT_WEBHOOK_AUTH) {
    const expected = env.REVENUECAT_WEBHOOK_AUTH.trim();
    const auth = (req.headers.get("Authorization") || "").trim();
    const bearerStripped = auth.startsWith("Bearer ") ? auth.slice(7).trim() : auth;
    if (auth !== expected && bearerStripped !== expected) {
      return json({ error: "Unauthorized webhook" }, 401);
    }
  }

  const payload = (await req.json().catch(() => null)) as {
    event?: Record<string, unknown>;
  } | null;
  const event = payload?.event;
  if (!event) return json({ error: "Missing event object" }, 400);

  const eventId = String(event.id || "").trim();
  const eventType = String(event.type || "").trim();

  if (eventType === "TEST") {
    return json({ ok: true, test: true, message: "InkMotion webhook verified" });
  }

  const userUuid = extractUuidFromEvent(event);
  if (!userUuid || !eventId) {
    return json({ ok: true, ignored: "missing valid UUID user_id or event.id" });
  }

  const rawProductId = String(
    (eventType === "PRODUCT_CHANGE" && typeof event.new_product_id === "string" && event.new_product_id) ||
      event.product_id ||
      ""
  ).trim();
  const normalizedProductId = normalizeProductId(rawProductId);
  const txRefId =
    typeof event.transaction_id === "string" && event.transaction_id.trim()
      ? event.transaction_id.trim()
      : eventId;
  const expirationAtMs = typeof event.expiration_at_ms === "number" ? event.expiration_at_ms : null;
  const purchasedAtMs = typeof event.purchased_at_ms === "number" ? event.purchased_at_ms : null;

  const pricing = await getPricingConfig(env);
  let secondsToGrant = 0;
  let planTier: string | null = null;
  let subStatus: string | null = null;

  if (
    eventType === "INITIAL_PURCHASE" ||
    eventType === "RENEWAL" ||
    eventType === "NON_RENEWING_PURCHASE" ||
    eventType === "PRODUCT_CHANGE"
  ) {
    const resolved = resolvePlanDetails(normalizedProductId, pricing);
    if (resolved) {
      secondsToGrant = resolved.seconds;
      planTier = resolved.planTier;
      subStatus = "active";
    } else {
      secondsToGrant = 900;
      planTier = normalizedProductId || "inkmotion_pack_15m";
      subStatus = "active";
    }
  } else if (eventType === "UNCANCELLATION") {
    subStatus = "active";
  } else if (eventType === "CANCELLATION") {
    subStatus = "cancelled";
  } else if (eventType === "EXPIRATION") {
    planTier = "free";
    subStatus = "expired";
  }

  await supabaseRest(env, "subscriptions?on_conflict=last_event_id", {
    method: "POST",
    headers: { Prefer: "resolution=merge-duplicates" },
    body: JSON.stringify({
      user_id: userUuid,
      product_id: normalizedProductId || "unknown",
      store: "play_store",
      status: subStatus || eventType.toLowerCase(),
      purchased_at: purchasedAtMs ? new Date(purchasedAtMs).toISOString() : null,
      expires_at: expirationAtMs ? new Date(expirationAtMs).toISOString() : null,
      last_event_id: eventId,
      raw_payload: payload,
      updated_at: new Date().toISOString(),
    }),
  });

  if (secondsToGrant > 0 || subStatus) {
    const grantRes = await supabaseRpc(env, "grant_seconds", {
      p_user_id: userUuid,
      p_seconds: secondsToGrant,
      p_tx_type: eventType === "RENEWAL" ? "subscription_renewal" : "purchase",
      p_reference_id: txRefId,
      p_description: `RevenueCat ${eventType} (${normalizedProductId || "pack"})`,
      p_plan_tier: planTier,
      p_sub_status: subStatus,
      p_expires_at: expirationAtMs ? new Date(expirationAtMs).toISOString() : null,
      p_metadata: { event_id: eventId, event_type: eventType, product_id: normalizedProductId, transaction_id: txRefId },
    });
    if (!grantRes.ok) {
      // Return 500 so RevenueCat retries instead of silently dropping paid quota
      return json({ error: "Failed to grant subscription quota", detail: grantRes.data }, 500);
    }
  }

  return json({ ok: true, processed: eventType, event_id: eventId, reference_id: txRefId });
}

interface RcSubscriberResponse {
  subscriber?: {
    subscriptions?: Record<
      string,
      {
        store_transaction_id?: string;
        purchase_date?: string;
        expires_date?: string | null;
        unsubscribe_detected_at?: string | null;
      }
    >;
    non_subscriptions?: Record<
      string,
      Array<{
        id?: string;
        store_transaction_id?: string;
        purchase_date?: string;
      }>
    >;
  };
}

async function handleBillingSync(req: Request, env: Env): Promise<Response> {
  const user = await verifySupabaseUser(req, env);
  if (!user) return json({ error: "Unauthorized: invalid Supabase token" }, 401);

  const [{ wallet: initialWallet }, pricing] = await Promise.all([
    ensureUserProfileAndWallet(env, user),
    getPricingConfig(env),
  ]);

  const rcSecret = (env.REVENUECAT_SECRET_API_KEY || "").trim();
  if (!rcSecret) {
    return json({
      ok: true,
      verified_via: "webhook_pending",
      granted_count: 0,
      wallet: initialWallet,
    });
  }

  const rcRes = await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(user.id)}`, {
    method: "GET",
    headers: {
      Authorization: `Bearer ${rcSecret}`,
      "Content-Type": "application/json",
    },
  });

  if (!rcRes.ok) {
    return json({
      ok: false,
      verified_via: "revenuecat_api_error",
      status: rcRes.status,
      wallet: initialWallet,
    });
  }

  const rcData = (await rcRes.json().catch(() => null)) as RcSubscriberResponse | null;
  const subObj = rcData?.subscriber;
  let grantedCount = 0;

  if (subObj?.non_subscriptions) {
    for (const [rawPid, entries] of Object.entries(subObj.non_subscriptions)) {
      const resolved = resolvePlanDetails(rawPid, pricing);
      if (!resolved || !Array.isArray(entries)) continue;
      for (const entry of entries) {
        const txId = (entry.store_transaction_id || entry.id || "").trim();
        if (!txId) continue;
        const grantRes = await supabaseRpc<Array<{ ok: boolean; duplicate: boolean }>>(env, "grant_seconds", {
          p_user_id: user.id,
          p_seconds: resolved.seconds,
          p_tx_type: "purchase",
          p_reference_id: txId,
          p_description: `RevenueCat verified pack (${resolved.planTier})`,
          p_plan_tier: resolved.planTier,
          p_sub_status: "active",
          p_expires_at: null,
          p_metadata: { source: "billing_sync", product_id: rawPid, purchase_date: entry.purchase_date ?? null },
        });
        const row = Array.isArray(grantRes.data) ? grantRes.data[0] : null;
        if (grantRes.ok && row?.ok && !row.duplicate) {
          grantedCount += 1;
        }
      }
    }
  }

  if (subObj?.subscriptions) {
    for (const [rawPid, sub] of Object.entries(subObj.subscriptions)) {
      const resolved = resolvePlanDetails(rawPid, pricing);
      if (!resolved) continue;
      const expMs = sub.expires_date ? Date.parse(sub.expires_date) : Number.NaN;
      const isActive = Number.isNaN(expMs) || expMs > Date.now();
      const txId = (sub.store_transaction_id || "").trim();
      if (isActive && txId) {
        const grantRes = await supabaseRpc<Array<{ ok: boolean; duplicate: boolean }>>(env, "grant_seconds", {
          p_user_id: user.id,
          p_seconds: resolved.seconds,
          p_tx_type: "purchase",
          p_reference_id: txId,
          p_description: `RevenueCat verified subscription (${resolved.planTier})`,
          p_plan_tier: resolved.planTier,
          p_sub_status: sub.unsubscribe_detected_at ? "cancelled" : "active",
          p_expires_at: sub.expires_date ?? null,
          p_metadata: { source: "billing_sync", product_id: rawPid, purchase_date: sub.purchase_date ?? null },
        });
        const row = Array.isArray(grantRes.data) ? grantRes.data[0] : null;
        if (grantRes.ok && row?.ok && !row.duplicate) {
          grantedCount += 1;
        }
      }
    }
  }

  const walletCheck = await supabaseRest<Array<Record<string, unknown>>>(
    env,
    `user_wallets?user_id=eq.${encodeURIComponent(user.id)}&select=*`
  );
  const freshWallet = Array.isArray(walletCheck.data) ? walletCheck.data[0] : initialWallet;

  return json({
    ok: true,
    verified_via: "revenuecat_api",
    granted_count: grantedCount,
    wallet: freshWallet,
  });
}

async function deleteSupabaseAuthUser(
  env: Env,
  userId: string
): Promise<{ ok: boolean; status: number; data: unknown }> {
  const baseUrl = cleanBaseUrl(env.SUPABASE_URL);
  const headers = new Headers();
  headers.set("apikey", env.SUPABASE_SERVICE_ROLE_KEY);
  if (!env.SUPABASE_SERVICE_ROLE_KEY.startsWith("sb_secret_")) {
    headers.set("Authorization", `Bearer ${env.SUPABASE_SERVICE_ROLE_KEY}`);
  }
  const res = await fetch(`${baseUrl}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
    method: "DELETE",
    headers,
  });
  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = text;
  }
  return { ok: res.ok, status: res.status, data: parsed };
}

async function handleAccountDelete(req: Request, env: Env): Promise<Response> {
  const user = await verifySupabaseUser(req, env);
  if (!user) return json({ error: "Unauthorized: invalid Supabase token" }, 401);

  const uid = encodeURIComponent(user.id);

  // Delete all per-user app data first (no FK cascade to auth.users in this schema).
  const tablesToClean: Array<{ table: string; filter: string }> = [
    { table: "ai_usage_logs", filter: `user_id=eq.${uid}` },
    { table: "credit_ledger", filter: `user_id=eq.${uid}` },
    { table: "subscriptions", filter: `user_id=eq.${uid}` },
    { table: "user_wallets", filter: `user_id=eq.${uid}` },
    { table: "user_profiles", filter: `id=eq.${uid}` },
  ];
  for (const item of tablesToClean) {
    const del = await supabaseRest(env, `${item.table}?${item.filter}`, { method: "DELETE" });
    if (!del.ok) {
      return json({ error: `Failed to delete ${item.table}`, detail: del.data }, 500);
    }
  }

  // Delete the Supabase Auth user (service-role admin endpoint).
  const authDel = await deleteSupabaseAuthUser(env, user.id);
  if (!authDel.ok && authDel.status !== 404) {
    return json({ error: "Failed to delete auth user", detail: authDel.data }, 502);
  }

  // Best-effort: remove RevenueCat subscriber record when secret API key is configured.
  const rcSecret = (env.REVENUECAT_SECRET_API_KEY || "").trim();
  if (rcSecret) {
    try {
      await fetch(`https://api.revenuecat.com/v1/subscribers/${encodeURIComponent(user.id)}`, {
        method: "DELETE",
        headers: { Authorization: `Bearer ${rcSecret}`, "Content-Type": "application/json" },
      });
    } catch {
      // Ignore — InkMotion account data is already deleted.
    }
  }

  return json({ ok: true, deleted: true, user_id: user.id });
}

export default {
  async fetch(req: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
    if (req.method === "OPTIONS") {
      return new Response(null, { status: 204, headers: CORS_HEADERS });
    }

    const url = new URL(req.url);
    const path = url.pathname;

    if (req.method === "GET" && path === "/health") {
      return json({ ok: true, service: "inkmotion-api", timestamp: new Date().toISOString() });
    }
    if (req.method === "POST" && path === "/v1/user/sync") {
      return handleUserSync(req, env);
    }
    if (req.method === "GET" && path === "/v1/wallet/balance") {
      return handleWalletBalance(req, env);
    }
    if (req.method === "POST" && path === "/v1/ai/generate") {
      return handleAiGenerate(req, env, ctx);
    }
    if (req.method === "POST" && path === "/v1/ai/settle") {
      return handleAiSettle(req, env);
    }
    if (req.method === "POST" && path === "/v1/billing/sync") {
      return handleBillingSync(req, env);
    }
    if (req.method === "POST" && path === "/v1/webhooks/revenuecat") {
      return handleRevenueCatWebhook(req, env);
    }
    if (req.method === "POST" && path === "/v1/account/delete") {
      return handleAccountDelete(req, env);
    }

    return json({ error: "Not found" }, 404);
  },

  async scheduled(_event: ScheduledEvent, env: Env, _ctx: ExecutionContext): Promise<void> {
    // Keep-Alive Cron (every 3 days): ping Supabase so free project never pauses
    await supabaseRest(env, "inkmotion_app_config?select=key&limit=1");
  },
};
