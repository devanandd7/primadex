export interface Env {
  SUPABASE_URL: string;
  SUPABASE_ANON_KEY: string;
  SUPABASE_SERVICE_ROLE_KEY: string;
  DEEPSEEK_API_KEY: string;
  REVENUECAT_WEBHOOK_AUTH?: string;
  DEEPSEEK_BASE_URL?: string;
  DEEPSEEK_MODEL_OVERRIDE?: string;
  DEFAULT_WELCOME_CREDITS?: string;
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

interface PricingConfig {
  welcome_bonus_credits: number;
  reserve_story_credits: number;
  reserve_chat_credits: number;
  credits_per_1k_tokens: number;
  deepseek_enabled: boolean;
  pro_monthly_credits: number;
  pro_monthly_product_id: string;
  pack_10m_credits: number;
  pack_10m_product_id: string;
}

const DEFAULT_PRICING: PricingConfig = {
  welcome_bonus_credits: 100,
  reserve_story_credits: 15,
  reserve_chat_credits: 3,
  credits_per_1k_tokens: 2,
  deepseek_enabled: true,
  pro_monthly_credits: 1500,
  pro_monthly_product_id: "inkmotion_pro_monthly",
  pack_10m_credits: 600,
  pack_10m_product_id: "credits_pack_10m",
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
    return { ...DEFAULT_PRICING, ...res.data[0].value };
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

  // Ensure wallet exists (if user was created before trigger was installed)
  const walletCheck = await supabaseRest<Array<Record<string, unknown>>>(
    env,
    `user_wallets?user_id=eq.${encodeURIComponent(user.id)}&select=*`
  );

  let wallet = Array.isArray(walletCheck.data) ? walletCheck.data[0] : null;
  if (!wallet) {
    const pricing = await getPricingConfig(env);
    const welcome = Number(env.DEFAULT_WELCOME_CREDITS ?? pricing.welcome_bonus_credits ?? 100);
    await supabaseRpc(env, "grant_credits", {
      p_user_id: user.id,
      p_amount: welcome,
      p_tx_type: "signup_bonus",
      p_reference_id: `signup_${user.id}`,
      p_description: "Welcome bonus credits on InkMotion sign-up",
    });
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
  const { profile, wallet } = await ensureUserProfileAndWallet(env, user, body);

  return json({
    ok: true,
    user: { id: user.id, email: user.email },
    profile,
    wallet,
  });
}

async function handleWalletBalance(req: Request, env: Env): Promise<Response> {
  const user = await verifySupabaseUser(req, env);
  if (!user) return json({ error: "Unauthorized: invalid Supabase token" }, 401);

  const { wallet } = await ensureUserProfileAndWallet(env, user);
  const ledgerRes = await supabaseRest<Array<Record<string, unknown>>>(
    env,
    `credit_ledger?user_id=eq.${encodeURIComponent(user.id)}&order=created_at.desc&limit=20`
  );
  const [pricing, appRelease] = await Promise.all([
    getPricingConfig(env),
    getAppReleaseConfig(env),
  ]);

  return json({
    ok: true,
    wallet,
    recent_ledger: Array.isArray(ledgerRes.data) ? ledgerRes.data : [],
    config: {
      pricing,
      app_release: appRelease,
    },
  });
}

async function handleAiGenerate(req: Request, env: Env): Promise<Response> {
  const user = await verifySupabaseUser(req, env);
  if (!user) return json({ error: "Unauthorized: invalid Supabase token" }, 401);

  if (!env.DEEPSEEK_API_KEY) {
    return json({ error: "Server DEEPSEEK_API_KEY is not configured" }, 500);
  }

  const pricing = await getPricingConfig(env);
  if (!pricing.deepseek_enabled) {
    return json({ error: "Cloud AI generation is temporarily paused by admin" }, 503);
  }

  const body = (await req.json().catch(() => null)) as Record<string, unknown> | null;
  if (!body || !Array.isArray(body.messages) || body.messages.length === 0) {
    return json({ error: "Missing messages array" }, 400);
  }

  const requestedModel = typeof body.model === "string" ? body.model : "deepseek-flash";
  const upstreamModel = env.DEEPSEEK_MODEL_OVERRIDE?.trim() || requestedModel;
  const actionType = typeof body.action_type === "string" ? body.action_type : "story";
  const durationPreset = typeof body.duration_preset === "string" ? body.duration_preset : null;
  const requestId =
    (typeof body.request_id === "string" && body.request_id.trim()) || crypto.randomUUID();

  const reserveAmount =
    actionType === "chat" ? pricing.reserve_chat_credits : pricing.reserve_story_credits;

  const reserveRes = await supabaseRpc<
    Array<{ ok: boolean; message: string; credits_balance: number; reserved_credits: number }>
  >(env, "reserve_credits", {
    p_user_id: user.id,
    p_amount: reserveAmount,
    p_request_id: requestId,
    p_model: requestedModel,
    p_action_type: actionType,
    p_duration_preset: durationPreset,
  });

  const reserveRow = Array.isArray(reserveRes.data) ? reserveRes.data[0] : null;
  if (!reserveRes.ok || !reserveRow) {
    return json({ error: "Failed to reserve credits", detail: reserveRes.data }, 500);
  }
  if (!reserveRow.ok) {
    return json(
      {
        error: "Insufficient credits. Upgrade to Pro or use offline Gemma 4 E2B.",
        code: reserveRow.message,
        credits_balance: reserveRow.credits_balance,
      },
      402
    );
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
        Authorization: `Bearer ${env.DEEPSEEK_API_KEY}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(deepseekPayload),
    });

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
      await supabaseRpc(env, "settle_credits", {
        p_user_id: user.id,
        p_request_id: requestId,
        p_actual_credits: 0,
        p_prompt_tokens: 0,
        p_completion_tokens: 0,
        p_cost_usd: 0,
        p_latency_ms: latencyMs,
        p_status: "failed",
        p_error: errMsg,
      });
      return json({ error: errMsg, credits_refunded: true }, aiRes.status);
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
    const actualCredits =
      totalTokens > 0
        ? Math.max(1, Math.ceil((totalTokens / 1000) * pricing.credits_per_1k_tokens))
        : reserveAmount;

    const settleRes = await supabaseRpc<
      Array<{ ok: boolean; credits_balance: number; credits_charged: number }>
    >(env, "settle_credits", {
      p_user_id: user.id,
      p_request_id: requestId,
      p_actual_credits: actualCredits,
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
        credits_charged: settleRow?.credits_charged ?? actualCredits,
        credits_balance: settleRow?.credits_balance ?? reserveRow.credits_balance,
        latency_ms: latencyMs,
      },
    });
  } catch (err) {
    const latencyMs = Date.now() - startedAt;
    const message = err instanceof Error ? err.message : "Upstream DeepSeek error";
    await supabaseRpc(env, "settle_credits", {
      p_user_id: user.id,
      p_request_id: requestId,
      p_actual_credits: 0,
      p_prompt_tokens: 0,
      p_completion_tokens: 0,
      p_cost_usd: 0,
      p_latency_ms: latencyMs,
      p_status: "failed",
      p_error: message,
    });
    return json({ error: message, credits_refunded: true }, 502);
  }
}

async function handleRevenueCatWebhook(req: Request, env: Env): Promise<Response> {
  if (env.REVENUECAT_WEBHOOK_AUTH) {
    const auth = req.headers.get("Authorization") || "";
    if (auth !== env.REVENUECAT_WEBHOOK_AUTH) {
      return json({ error: "Unauthorized webhook" }, 401);
    }
  }

  const payload = (await req.json().catch(() => null)) as {
    event?: Record<string, unknown>;
  } | null;
  const event = payload?.event;
  if (!event) return json({ error: "Missing event object" }, 400);

  const eventId = String(event.id || "");
  const eventType = String(event.type || "");
  const appUserId = String(event.app_user_id || "");
  const productId = String(event.product_id || "");
  const expirationAtMs = typeof event.expiration_at_ms === "number" ? event.expiration_at_ms : null;
  const purchasedAtMs = typeof event.purchased_at_ms === "number" ? event.purchased_at_ms : null;

  if (!appUserId || !eventId) {
    return json({ ok: true, ignored: "missing app_user_id or event.id" });
  }

  const pricing = await getPricingConfig(env);
  let creditsToGrant = 0;
  let planTier: string | null = null;
  let subStatus: string | null = null;

  if (
    eventType === "INITIAL_PURCHASE" ||
    eventType === "RENEWAL" ||
    eventType === "NON_RENEWING_PURCHASE"
  ) {
    if (productId === pricing.pro_monthly_product_id || productId.includes("pro")) {
      creditsToGrant = pricing.pro_monthly_credits;
      planTier = "pro_monthly";
      subStatus = "active";
    } else if (productId === pricing.pack_10m_product_id || productId.includes("pack")) {
      creditsToGrant = pricing.pack_10m_credits;
      planTier = "credit_pack";
    } else {
      creditsToGrant = pricing.pack_10m_credits;
    }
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
      user_id: appUserId,
      product_id: productId || "unknown",
      store: "play_store",
      status: subStatus || eventType.toLowerCase(),
      purchased_at: purchasedAtMs ? new Date(purchasedAtMs).toISOString() : null,
      expires_at: expirationAtMs ? new Date(expirationAtMs).toISOString() : null,
      last_event_id: eventId,
      raw_payload: payload,
      updated_at: new Date().toISOString(),
    }),
  });

  if (creditsToGrant > 0 || subStatus) {
    await supabaseRpc(env, "grant_credits", {
      p_user_id: appUserId,
      p_amount: creditsToGrant,
      p_tx_type: eventType === "RENEWAL" ? "subscription_renewal" : "purchase",
      p_reference_id: eventId,
      p_description: `RevenueCat ${eventType} (${productId})`,
      p_plan_tier: planTier,
      p_sub_status: subStatus,
      p_expires_at: expirationAtMs ? new Date(expirationAtMs).toISOString() : null,
      p_metadata: { event_type: eventType, product_id: productId },
    });
  }

  return json({ ok: true, processed: eventType, event_id: eventId });
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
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
      return handleAiGenerate(req, env);
    }
    if (req.method === "POST" && path === "/v1/webhooks/revenuecat") {
      return handleRevenueCatWebhook(req, env);
    }

    return json({ error: "Not found" }, 404);
  },

  async scheduled(_event: ScheduledEvent, env: Env, _ctx: ExecutionContext): Promise<void> {
    // Keep-Alive Cron (every 3 days): ping Supabase so free project never pauses
    await supabaseRest(env, "inkmotion_app_config?select=key&limit=1");
  },
};


