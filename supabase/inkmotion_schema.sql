-- ============================================================================
-- InkMotion — Seconds-Based Subscription, Quota & Dynamic API Key Schema
-- Note: Monthly device telemetry & app logs stay in MongoDB Atlas
-- (`inkmotion_analytics.monthly_logs`). All user account info, second wallets,
-- ledgers, AI usage logs, subscriptions, API keys, and config live in Supabase.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. User Account Info (linked to Supabase auth.users)
CREATE TABLE IF NOT EXISTS public.user_profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email TEXT,
    full_name TEXT,
    avatar_url TEXT,
    phone_number TEXT,
    auth_provider TEXT DEFAULT 'email',
    install_id TEXT,
    device_model TEXT,
    android_version TEXT,
    app_version_name TEXT,
    platform TEXT NOT NULL DEFAULT 'android',
    last_login_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_user_profiles_email ON public.user_profiles (email);
CREATE INDEX IF NOT EXISTS idx_user_profiles_last_login ON public.user_profiles (last_login_at DESC);

-- 2. User Video Seconds Wallet & Subscription State
CREATE TABLE IF NOT EXISTS public.user_wallets (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    seconds_balance BIGINT NOT NULL DEFAULT 0 CHECK (seconds_balance >= 0),
    reserved_seconds BIGINT NOT NULL DEFAULT 0 CHECK (reserved_seconds >= 0),
    lifetime_seconds_granted BIGINT NOT NULL DEFAULT 0 CHECK (lifetime_seconds_granted >= 0),
    lifetime_seconds_spent BIGINT NOT NULL DEFAULT 0 CHECK (lifetime_seconds_spent >= 0),
    plan_tier TEXT NOT NULL DEFAULT 'free',
    subscription_status TEXT NOT NULL DEFAULT 'inactive',
    subscription_expires_at TIMESTAMPTZ,
    revenuecat_app_user_id TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Immutable Seconds Ledger
CREATE TABLE IF NOT EXISTS public.credit_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    delta_seconds BIGINT NOT NULL,
    balance_after_seconds BIGINT NOT NULL,
    tx_type TEXT NOT NULL,
    reference_id TEXT,
    description TEXT,
    metadata JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_credit_ledger_user_created ON public.credit_ledger (user_id, created_at DESC);
CREATE UNIQUE INDEX IF NOT EXISTS idx_credit_ledger_idempotent
    ON public.credit_ledger (tx_type, reference_id)
    WHERE reference_id IS NOT NULL;

-- 4. DeepSeek & AI Usage Logs
CREATE TABLE IF NOT EXISTS public.ai_usage_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    request_id TEXT NOT NULL UNIQUE,
    model TEXT NOT NULL,
    action_type TEXT NOT NULL DEFAULT 'story',
    duration_preset TEXT,
    video_seconds INTEGER NOT NULL DEFAULT 60,
    prompt_tokens INTEGER NOT NULL DEFAULT 0,
    completion_tokens INTEGER NOT NULL DEFAULT 0,
    total_tokens INTEGER NOT NULL DEFAULT 0,
    estimated_cost_usd NUMERIC(10, 6) NOT NULL DEFAULT 0,
    seconds_reserved BIGINT NOT NULL DEFAULT 0,
    seconds_charged BIGINT NOT NULL DEFAULT 0,
    is_admin_bypass BOOLEAN NOT NULL DEFAULT false,
    latency_ms INTEGER NOT NULL DEFAULT 0,
    status TEXT NOT NULL DEFAULT 'pending',
    error_message TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    settled_at TIMESTAMPTZ
);

CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_user_created ON public.ai_usage_logs (user_id, created_at DESC);
CREATE INDEX IF NOT EXISTS idx_ai_usage_logs_created ON public.ai_usage_logs (created_at DESC);

-- 5. Subscriptions (Play Store / RevenueCat)
CREATE TABLE IF NOT EXISTS public.subscriptions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
    product_id TEXT NOT NULL,
    entitlement_id TEXT,
    store TEXT NOT NULL DEFAULT 'play_store',
    status TEXT NOT NULL DEFAULT 'active',
    period_type TEXT,
    purchased_at TIMESTAMPTZ,
    expires_at TIMESTAMPTZ,
    last_event_id TEXT UNIQUE,
    raw_payload JSONB NOT NULL DEFAULT '{}'::jsonb,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON public.subscriptions (user_id, updated_at DESC);

-- 6. Admin-Managed DeepSeek API Keys (Server-only via service_role)
CREATE TABLE IF NOT EXISTS public.inkmotion_api_keys (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    provider TEXT NOT NULL DEFAULT 'deepseek',
    api_key TEXT NOT NULL,
    is_active BOOLEAN NOT NULL DEFAULT false,
    created_by TEXT,
    last_used_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS idx_inkmotion_api_keys_active ON public.inkmotion_api_keys (is_active, created_at DESC);

-- 7. App Remote Config (Plans, Pricing, Admin Emails, App Release)
CREATE TABLE IF NOT EXISTS public.inkmotion_app_config (
    key TEXT PRIMARY KEY,
    value JSONB NOT NULL,
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

INSERT INTO public.inkmotion_app_config (key, value)
VALUES
    (
        'pricing',
        '{
            "welcome_bonus_seconds": 0,
            "min_video_charge_seconds": 60,
            "chat_charge_seconds": 15,
            "deepseek_enabled": true,
            "admin_emails": ["primadex.online@gmail.com"],
            "plans": [
                {
                    "id": "inkmotion_pack_15m",
                    "name": "Starter 15 Min",
                    "display_duration": "15 Minutes",
                    "price_inr": 49,
                    "seconds": 900,
                    "badge": "STARTER"
                },
                {
                    "id": "inkmotion_pack_35m",
                    "name": "Creator 35 Min",
                    "display_duration": "35 Minutes",
                    "price_inr": 99,
                    "seconds": 2100,
                    "badge": "POPULAR"
                },
                {
                    "id": "inkmotion_pack_60m",
                    "name": "Pro 1 Hour",
                    "display_duration": "1 Hour",
                    "price_inr": 149,
                    "seconds": 3600,
                    "badge": "BEST VALUE"
                }
            ]
        }'::jsonb
    ),
    (
        'app_release',
        '{
            "min_version_code": 1,
            "latest_version_name": "1.0",
            "force_update": false,
            "maintenance_mode": false,
            "notice": ""
        }'::jsonb
    )
ON CONFLICT (key) DO UPDATE SET
    value = EXCLUDED.value,
    updated_at = now();

-- ============================================================================
-- Automatic Trigger: Create Profile + Wallet on Sign-Up
-- ============================================================================
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_welcome_seconds BIGINT := 0;
    v_cfg JSONB;
    v_provider TEXT;
    v_full_name TEXT;
    v_avatar TEXT;
BEGIN
    SELECT value INTO v_cfg FROM public.inkmotion_app_config WHERE key = 'pricing';
    IF v_cfg IS NOT NULL AND (v_cfg ? 'welcome_bonus_seconds') THEN
        v_welcome_seconds := GREATEST(0, (v_cfg->>'welcome_bonus_seconds')::BIGINT);
    END IF;

    v_provider := COALESCE(NEW.raw_app_meta_data->>'provider', 'email');
    v_full_name := COALESCE(
        NEW.raw_user_meta_data->>'full_name',
        NEW.raw_user_meta_data->>'name',
        split_part(COALESCE(NEW.email, ''), '@', 1)
    );
    v_avatar := COALESCE(
        NEW.raw_user_meta_data->>'avatar_url',
        NEW.raw_user_meta_data->>'picture'
    );

    INSERT INTO public.user_profiles (
        id, email, full_name, avatar_url, phone_number, auth_provider, last_login_at
    ) VALUES (
        NEW.id, NEW.email, NULLIF(v_full_name, ''), v_avatar, NEW.phone, v_provider, now()
    )
    ON CONFLICT (id) DO UPDATE SET
        email = COALESCE(EXCLUDED.email, public.user_profiles.email),
        full_name = COALESCE(EXCLUDED.full_name, public.user_profiles.full_name),
        avatar_url = COALESCE(EXCLUDED.avatar_url, public.user_profiles.avatar_url),
        auth_provider = COALESCE(EXCLUDED.auth_provider, public.user_profiles.auth_provider),
        updated_at = now();

    INSERT INTO public.user_wallets (
        user_id, seconds_balance, lifetime_seconds_granted, revenuecat_app_user_id
    ) VALUES (
        NEW.id, v_welcome_seconds, v_welcome_seconds, NEW.id::TEXT
    )
    ON CONFLICT (user_id) DO NOTHING;

    IF v_welcome_seconds > 0 THEN
        INSERT INTO public.credit_ledger (
            user_id, delta_seconds, balance_after_seconds, tx_type, reference_id, description
        ) VALUES (
            NEW.id,
            v_welcome_seconds,
            v_welcome_seconds,
            'signup_bonus',
            'signup_' || NEW.id::TEXT,
            'Welcome bonus seconds on InkMotion sign-up'
        )
        ON CONFLICT (tx_type, reference_id) WHERE reference_id IS NOT NULL DO NOTHING;
    END IF;

    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

-- ============================================================================
-- Atomic RPC 1: reserve_seconds (Row-locked ACID reservation, min 60s on video)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.reserve_seconds(
    p_user_id UUID,
    p_seconds BIGINT,
    p_request_id TEXT,
    p_model TEXT,
    p_action_type TEXT DEFAULT 'story',
    p_duration_preset TEXT DEFAULT NULL,
    p_video_seconds INTEGER DEFAULT 60
)
RETURNS TABLE (
    ok BOOLEAN,
    message TEXT,
    seconds_balance BIGINT,
    reserved_seconds BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_wallet public.user_wallets%ROWTYPE;
    v_new_balance BIGINT;
    v_new_reserved BIGINT;
BEGIN
    IF p_seconds <= 0 THEN
        RAISE EXCEPTION 'Reservation seconds must be positive';
    END IF;

    INSERT INTO public.user_wallets (user_id, seconds_balance, revenuecat_app_user_id)
    VALUES (p_user_id, 0, p_user_id::TEXT)
    ON CONFLICT (user_id) DO NOTHING;

    SELECT * INTO v_wallet
    FROM public.user_wallets
    WHERE user_id = p_user_id
    FOR UPDATE;

    IF EXISTS (SELECT 1 FROM public.ai_usage_logs WHERE request_id = p_request_id) THEN
        RETURN QUERY SELECT true, 'already_reserved'::TEXT, v_wallet.seconds_balance, v_wallet.reserved_seconds;
        RETURN;
    END IF;

    IF v_wallet.seconds_balance < p_seconds THEN
        RETURN QUERY SELECT false, 'subscription_required'::TEXT, v_wallet.seconds_balance, v_wallet.reserved_seconds;
        RETURN;
    END IF;

    v_new_balance := v_wallet.seconds_balance - p_seconds;
    v_new_reserved := v_wallet.reserved_seconds + p_seconds;

    UPDATE public.user_wallets
    SET seconds_balance = v_new_balance,
        reserved_seconds = v_new_reserved,
        updated_at = now()
    WHERE user_id = p_user_id;

    INSERT INTO public.credit_ledger (
        user_id, delta_seconds, balance_after_seconds, tx_type, reference_id, description, metadata
    ) VALUES (
        p_user_id,
        -p_seconds,
        v_new_balance,
        'ai_reserve',
        p_request_id,
        format('Reserved %ss for %s (%s)', p_seconds, p_action_type, p_model),
        jsonb_build_object('model', p_model, 'action_type', p_action_type, 'duration_preset', p_duration_preset, 'video_seconds', p_video_seconds)
    );

    INSERT INTO public.ai_usage_logs (
        user_id, request_id, model, action_type, duration_preset, video_seconds, seconds_reserved, status
    ) VALUES (
        p_user_id, p_request_id, p_model, p_action_type, p_duration_preset, GREATEST(0, p_video_seconds), p_seconds, 'pending'
    );

    RETURN QUERY SELECT true, 'reserved'::TEXT, v_new_balance, v_new_reserved;
END;
$$;

-- ============================================================================
-- Atomic RPC 2: settle_seconds (Finalize charge or full refund on failure)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.settle_seconds(
    p_user_id UUID,
    p_request_id TEXT,
    p_actual_seconds BIGINT,
    p_prompt_tokens INTEGER DEFAULT 0,
    p_completion_tokens INTEGER DEFAULT 0,
    p_cost_usd NUMERIC DEFAULT 0,
    p_latency_ms INTEGER DEFAULT 0,
    p_status TEXT DEFAULT 'success',
    p_error TEXT DEFAULT NULL
)
RETURNS TABLE (
    ok BOOLEAN,
    seconds_balance BIGINT,
    seconds_charged BIGINT
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_wallet public.user_wallets%ROWTYPE;
    v_usage public.ai_usage_logs%ROWTYPE;
    v_reserved BIGINT;
    v_final_charge BIGINT;
    v_diff BIGINT;
    v_new_balance BIGINT;
    v_new_reserved BIGINT;
BEGIN
    SELECT * INTO v_wallet
    FROM public.user_wallets
    WHERE user_id = p_user_id
    FOR UPDATE;

    SELECT * INTO v_usage
    FROM public.ai_usage_logs
    WHERE request_id = p_request_id AND user_id = p_user_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RETURN QUERY SELECT false, COALESCE(v_wallet.seconds_balance, 0), 0::BIGINT;
        RETURN;
    END IF;

    IF v_usage.status <> 'pending' THEN
        RETURN QUERY SELECT true, v_wallet.seconds_balance, v_usage.seconds_charged;
        RETURN;
    END IF;

    v_reserved := v_usage.seconds_reserved;

    IF p_status = 'failed' THEN
        v_final_charge := 0;
    ELSE
        v_final_charge := GREATEST(1, p_actual_seconds);
        IF v_final_charge > v_reserved THEN
            v_final_charge := LEAST(v_final_charge, v_reserved + v_wallet.seconds_balance);
        END IF;
    END IF;

    v_diff := v_reserved - v_final_charge;
    v_new_balance := GREATEST(0, v_wallet.seconds_balance + v_diff);
    v_new_reserved := GREATEST(0, v_wallet.reserved_seconds - v_reserved);

    UPDATE public.user_wallets
    SET seconds_balance = v_new_balance,
        reserved_seconds = v_new_reserved,
        lifetime_seconds_spent = lifetime_seconds_spent + v_final_charge,
        updated_at = now()
    WHERE user_id = p_user_id;

    UPDATE public.ai_usage_logs
    SET prompt_tokens = GREATEST(0, p_prompt_tokens),
        completion_tokens = GREATEST(0, p_completion_tokens),
        total_tokens = GREATEST(0, p_prompt_tokens) + GREATEST(0, p_completion_tokens),
        estimated_cost_usd = COALESCE(p_cost_usd, 0),
        seconds_charged = v_final_charge,
        latency_ms = GREATEST(0, p_latency_ms),
        status = p_status,
        error_message = p_error,
        settled_at = now()
    WHERE id = v_usage.id;

    IF v_diff > 0 THEN
        INSERT INTO public.credit_ledger (
            user_id, delta_seconds, balance_after_seconds, tx_type, reference_id, description
        ) VALUES (
            p_user_id,
            v_diff,
            v_new_balance,
            'ai_settle_refund',
            p_request_id,
            CASE WHEN p_status = 'failed'
                 THEN 'Full seconds refund after AI generation failure'
                 ELSE format('Refunded %ss unused reserved time', v_diff)
            END
        )
        ON CONFLICT (tx_type, reference_id) WHERE reference_id IS NOT NULL DO NOTHING;
    ELSIF v_diff < 0 THEN
        INSERT INTO public.credit_ledger (
            user_id, delta_seconds, balance_after_seconds, tx_type, reference_id, description
        ) VALUES (
            p_user_id,
            v_diff,
            v_new_balance,
            'ai_settle_extra',
            p_request_id,
            format('Charged %ss additional video duration', ABS(v_diff))
        )
        ON CONFLICT (tx_type, reference_id) WHERE reference_id IS NOT NULL DO NOTHING;
    END IF;

    RETURN QUERY SELECT true, v_new_balance, v_final_charge;
END;
$$;

-- ============================================================================
-- Atomic RPC 3: grant_seconds (Purchases, renewals, admin grants)
-- ============================================================================
CREATE OR REPLACE FUNCTION public.grant_seconds(
    p_user_id UUID,
    p_seconds BIGINT,
    p_tx_type TEXT,
    p_reference_id TEXT DEFAULT NULL,
    p_description TEXT DEFAULT NULL,
    p_plan_tier TEXT DEFAULT NULL,
    p_sub_status TEXT DEFAULT NULL,
    p_expires_at TIMESTAMPTZ DEFAULT NULL,
    p_metadata JSONB DEFAULT '{}'::jsonb
)
RETURNS TABLE (
    ok BOOLEAN,
    seconds_balance BIGINT,
    duplicate BOOLEAN
)
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
    v_wallet public.user_wallets%ROWTYPE;
    v_new_balance BIGINT;
BEGIN
    INSERT INTO public.user_wallets (user_id, seconds_balance, revenuecat_app_user_id)
    VALUES (p_user_id, 0, p_user_id::TEXT)
    ON CONFLICT (user_id) DO NOTHING;

    SELECT * INTO v_wallet
    FROM public.user_wallets
    WHERE user_id = p_user_id
    FOR UPDATE;

    IF p_reference_id IS NOT NULL AND EXISTS (
        SELECT 1 FROM public.credit_ledger
        WHERE tx_type = p_tx_type AND reference_id = p_reference_id
    ) THEN
        RETURN QUERY SELECT true, v_wallet.seconds_balance, true;
        RETURN;
    END IF;

    v_new_balance := GREATEST(0, v_wallet.seconds_balance + p_seconds);

    UPDATE public.user_wallets
    SET seconds_balance = v_new_balance,
        lifetime_seconds_granted = lifetime_seconds_granted + GREATEST(0, p_seconds),
        plan_tier = COALESCE(p_plan_tier, plan_tier),
        subscription_status = COALESCE(p_sub_status, subscription_status),
        subscription_expires_at = COALESCE(p_expires_at, subscription_expires_at),
        updated_at = now()
    WHERE user_id = p_user_id;

    INSERT INTO public.credit_ledger (
        user_id, delta_seconds, balance_after_seconds, tx_type, reference_id, description, metadata
    ) VALUES (
        p_user_id,
        p_seconds,
        v_new_balance,
        p_tx_type,
        p_reference_id,
        COALESCE(p_description, p_tx_type),
        COALESCE(p_metadata, '{}'::jsonb)
    );

    RETURN QUERY SELECT true, v_new_balance, false;
END;
$$;

-- ============================================================================
-- Row Level Security (RLS)
-- ============================================================================
ALTER TABLE public.user_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.user_wallets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.credit_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.ai_usage_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.subscriptions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inkmotion_api_keys ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.inkmotion_app_config ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Users can view own profile" ON public.user_profiles;
CREATE POLICY "Users can view own profile"
    ON public.user_profiles FOR SELECT
    USING ((select auth.uid()) = id);

DROP POLICY IF EXISTS "Users can insert own profile" ON public.user_profiles;
CREATE POLICY "Users can insert own profile"
    ON public.user_profiles FOR INSERT
    WITH CHECK ((select auth.uid()) = id);

DROP POLICY IF EXISTS "Users can update own profile" ON public.user_profiles;
CREATE POLICY "Users can update own profile"
    ON public.user_profiles FOR UPDATE
    USING ((select auth.uid()) = id)
    WITH CHECK ((select auth.uid()) = id);

DROP POLICY IF EXISTS "Users can view own wallet" ON public.user_wallets;
CREATE POLICY "Users can view own wallet"
    ON public.user_wallets FOR SELECT
    USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can view own ledger" ON public.credit_ledger;
CREATE POLICY "Users can view own ledger"
    ON public.credit_ledger FOR SELECT
    USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can view own ai usage" ON public.ai_usage_logs;
CREATE POLICY "Users can view own ai usage"
    ON public.ai_usage_logs FOR SELECT
    USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Users can view own subscriptions" ON public.subscriptions;
CREATE POLICY "Users can view own subscriptions"
    ON public.subscriptions FOR SELECT
    USING ((select auth.uid()) = user_id);

DROP POLICY IF EXISTS "Anyone can read app config" ON public.inkmotion_app_config;
CREATE POLICY "Anyone can read app config"
    ON public.inkmotion_app_config FOR SELECT
    USING (true);
