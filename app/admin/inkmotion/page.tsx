"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Cpu,
  CreditCard,
  Database,
  KeyRound,
  Plus,
  RefreshCw,
  Save,
  Search,
  Server,
  Settings,
  Smartphone,
  Sparkles,
  Trash2,
  Users,
  X,
} from "lucide-react";
import Navbar from "@/components/ui/Navbar";
import Footer from "@/components/ui/Footer";

type TabId = "users" | "ai" | "ledger" | "apikeys" | "telemetry" | "config";

interface PlanItem {
  id: string;
  name: string;
  display_duration: string;
  price_inr: number;
  seconds: number;
  badge: string;
}

interface OverviewData {
  status: {
    supabaseConfigured: boolean;
    mongoConfigured: boolean;
    workerUrl: string;
  };
  supabase: {
    totalUsers: number;
    activeProSubscribers: number;
    totalSecondsBalance: number;
    totalSecondsSpent: number;
    totalAiRequests: number;
    successfulAiRequests: number;
    failedAiRequests: number;
    totalTokens: number;
    totalEstimatedCostUsd: number;
    activeApiKeyName: string | null;
    error: string | null;
  };
  mongo: {
    totalMonthlyDocs: number;
    uniqueInstalls: number;
    totalSessions: number;
    totalVideosGenerated: number;
    totalExports: number;
    totalErrorsAndCrashes: number;
    fatalCrashes: number;
    error: string | null;
  };
}

interface InkUserRow {
  id: string;
  email?: string | null;
  full_name?: string | null;
  auth_provider?: string | null;
  device_model?: string | null;
  app_version_name?: string | null;
  last_login_at?: string | null;
  wallet?: {
    seconds_balance: number;
    reserved_seconds: number;
    lifetime_seconds_granted: number;
    lifetime_seconds_spent: number;
    plan_tier: string;
    subscription_status: string;
  } | null;
  ai_stats?: { requests: number; tokens: number };
}

interface AiLogRow {
  id: string;
  request_id: string;
  user_id: string;
  model: string;
  action_type: string;
  duration_preset?: string | null;
  video_seconds?: number;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  estimated_cost_usd: number;
  seconds_charged: number;
  is_admin_bypass?: boolean;
  latency_ms: number;
  status: string;
  error_message?: string | null;
  created_at: string;
  user?: { email?: string | null; full_name?: string | null } | null;
}

interface LedgerRow {
  id: string;
  user_id: string;
  delta_seconds: number;
  balance_after_seconds: number;
  tx_type: string;
  description?: string | null;
  created_at: string;
  user?: { email?: string | null; full_name?: string | null } | null;
}

interface SubscriptionRow {
  id: string;
  user_id: string;
  product_id: string;
  store: string;
  status: string;
  expires_at?: string | null;
  user?: { email?: string | null; full_name?: string | null } | null;
}

interface ApiKeyRow {
  id: string;
  name: string;
  provider: string;
  masked_key: string;
  is_active: boolean;
  created_by: string | null;
  last_used_at: string | null;
  created_at: string;
}

interface MongoTelemetryDoc {
  _id: string;
  monthKey?: string;
  syncedAtMs?: number;
  identity?: {
    installId?: string;
    clerkUserEmail?: string;
    clerkFullName?: string;
  };
  device?: {
    deviceModel?: string;
    androidVersion?: string;
    appVersionName?: string;
  };
  sessionMetrics?: {
    sessionCount?: number;
    avgSessionDurationMs?: number;
  };
  environment?: {
    avgBatteryPercent?: number;
    avgBrightnessPercent?: number;
    latestLocation?: { timezone?: string; locale?: string };
  };
  storageAndPermissions?: {
    fileSavingStats?: {
      exportAttempts?: number;
      exportSuccesses?: number;
    };
  };
  appWorkingStats?: {
    videosGenerated?: number;
  };
  activityLogs?: Array<{ timestampMs: number; action: string; details: string }>;
  errorAndCrashLogs?: Array<{
    timestampMs: number;
    isFatalCrash: boolean;
    source: string;
    message: string;
    stackTraceSnippet?: string;
  }>;
}

function fmtDate(val?: string | number | null): string {
  if (!val) return "—";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "—";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function fmtSecondsAsMin(totalSec?: number | null): string {
  const s = Math.max(0, Number(totalSec || 0));
  if (s === 0) return "0m";
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const rem = s % 60;
  if (h > 0) return rem > 0 ? `${h}h ${m}m ${rem}s` : `${h}h ${m}m`;
  if (m > 0) return rem > 0 ? `${m}m ${rem}s` : `${m}m`;
  return `${rem}s`;
}

export default function InkMotionAdminPage() {
  const [tab, setTab] = useState<TabId>("users");
  const [loading, setLoading] = useState(true);
  const [overview, setOverview] = useState<OverviewData | null>(null);

  const [users, setUsers] = useState<InkUserRow[]>([]);
  const [userQuery, setUserQuery] = useState("");

  const [aiLogs, setAiLogs] = useState<AiLogRow[]>([]);
  const [ledger, setLedger] = useState<LedgerRow[]>([]);
  const [subscriptions, setSubscriptions] = useState<SubscriptionRow[]>([]);
  const [apiKeys, setApiKeys] = useState<ApiKeyRow[]>([]);

  const [newKeyName, setNewKeyName] = useState("");
  const [newKeyValue, setNewKeyValue] = useState("");
  const [keyBusy, setKeyBusy] = useState(false);
  const [keyMsg, setKeyMsg] = useState<string | null>(null);

  const [telemetry, setTelemetry] = useState<MongoTelemetryDoc[]>([]);
  const [telemetryQuery, setTelemetryQuery] = useState("");
  const [telemetryMonth, setTelemetryMonth] = useState("");
  const [selectedTelemetry, setSelectedTelemetry] = useState<MongoTelemetryDoc | null>(null);

  const [pricingCfg, setPricingCfg] = useState({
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
    ] as PlanItem[],
  });
  const [adminEmailsText, setAdminEmailsText] = useState("primadex.online@gmail.com");
  const [releaseCfg, setReleaseCfg] = useState({
    min_version_code: 1,
    latest_version_name: "1.0",
    force_update: false,
    maintenance_mode: false,
    notice: "",
  });
  const [savingConfig, setSavingConfig] = useState(false);
  const [configMsg, setConfigMsg] = useState<string | null>(null);

  const [creditModalUser, setCreditModalUser] = useState<InkUserRow | null>(null);
  const [secondsDelta, setSecondsDelta] = useState("900");
  const [creditReason, setCreditReason] = useState("Starter 15 Min pack granted by Admin");
  const [creditPlanTier, setCreditPlanTier] = useState("inkmotion_pack_15m");
  const [creditSubStatus, setCreditSubStatus] = useState("active");
  const [adjustingCredits, setAdjustingCredits] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, uRes, aiRes, keyRes, telRes, cfgRes] = await Promise.all([
        fetch("/api/admin/inkmotion/overview"),
        fetch(`/api/admin/inkmotion/users?q=${encodeURIComponent(userQuery)}`),
        fetch("/api/admin/inkmotion/ai-logs"),
        fetch("/api/admin/inkmotion/api-keys"),
        fetch(
          `/api/admin/inkmotion/telemetry?q=${encodeURIComponent(telemetryQuery)}&month=${encodeURIComponent(telemetryMonth)}`
        ),
        fetch("/api/admin/inkmotion/config"),
      ]);

      if (ovRes.ok) setOverview(await ovRes.json());
      if (uRes.ok) {
        const uData = await uRes.json();
        setUsers(uData.users || []);
      }
      if (aiRes.ok) {
        const aiData = await aiRes.json();
        setAiLogs(aiData.aiLogs || []);
        setLedger(aiData.ledger || []);
        setSubscriptions(aiData.subscriptions || []);
      }
      if (keyRes.ok) {
        const kData = await keyRes.json();
        setApiKeys(kData.keys || []);
      }
      if (telRes.ok) {
        const tData = await telRes.json();
        setTelemetry(tData.logs || []);
      }
      if (cfgRes.ok) {
        const cData = await cfgRes.json();
        if (cData.config?.pricing) {
          setPricingCfg((p) => ({ ...p, ...cData.config.pricing }));
          if (Array.isArray(cData.config.pricing.admin_emails)) {
            setAdminEmailsText(cData.config.pricing.admin_emails.join(", "));
          }
        }
        if (cData.config?.app_release) setReleaseCfg((r) => ({ ...r, ...cData.config.app_release }));
      }
    } catch (err) {
      console.error("Failed loading InkMotion admin data:", err);
    } finally {
      setLoading(false);
    }
  }, [userQuery, telemetryQuery, telemetryMonth]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleAdjustSeconds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creditModalUser) return;
    setAdjustingCredits(true);
    try {
      const res = await fetch("/api/admin/inkmotion/credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: creditModalUser.id,
          seconds: Number(secondsDelta) || 0,
          description: creditReason,
          planTier: creditPlanTier || null,
          subscriptionStatus: creditSubStatus || null,
        }),
      });
      if (res.ok) {
        setCreditModalUser(null);
        await loadAll();
      }
    } finally {
      setAdjustingCredits(false);
    }
  };

  const handleAddApiKey = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newKeyName.trim() || !newKeyValue.trim()) return;
    setKeyBusy(true);
    setKeyMsg(null);
    try {
      const res = await fetch("/api/admin/inkmotion/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "create",
          name: newKeyName.trim(),
          apiKey: newKeyValue.trim(),
          activate: true,
        }),
      });
      const data = await res.json();
      if (!res.ok) {
        setKeyMsg(data.error || "Failed adding key");
      } else {
        setNewKeyName("");
        setNewKeyValue("");
        setKeyMsg("DeepSeek API key saved and activated live!");
        await loadAll();
      }
    } finally {
      setKeyBusy(false);
    }
  };

  const handleKeyAction = async (action: "activate" | "delete", id: string) => {
    setKeyBusy(true);
    try {
      await fetch("/api/admin/inkmotion/api-keys", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action, id }),
      });
      await loadAll();
    } finally {
      setKeyBusy(false);
    }
  };

  const handleSaveConfig = async () => {
    setSavingConfig(true);
    setConfigMsg(null);
    const parsedAdmins = adminEmailsText
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    try {
      await Promise.all([
        fetch("/api/admin/inkmotion/config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            key: "pricing",
            value: { ...pricingCfg, admin_emails: parsedAdmins },
          }),
        }),
        fetch("/api/admin/inkmotion/config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key: "app_release", value: releaseCfg }),
        }),
      ]);
      setConfigMsg("Pricing plans, rules & app config saved to Supabase.");
      await loadAll();
    } catch {
      setConfigMsg("Failed saving configuration.");
    } finally {
      setSavingConfig(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#050505] text-white">
      <Navbar />

      <main className="pt-28 pb-20 px-6 max-w-7xl mx-auto">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
          <div>
            <Link
              href="/admin"
              className="inline-flex items-center gap-2 text-xs text-white/50 hover:text-white mb-3 transition-colors"
            >
              <ArrowLeft size={14} /> Back to Master Control
            </Link>
            <h1 className="text-3xl md:text-4xl font-bold tracking-tight flex items-center gap-3">
              <span className="w-10 h-10 rounded-2xl bg-sky-500/20 border border-sky-400/30 flex items-center justify-center text-sky-400">
                <Sparkles size={20} />
              </span>
              InkMotion <span className="text-sky-400 italic font-serif">Command Center</span>
            </h1>
            <p className="text-sm text-white/50 mt-1">
              Seconds-based Pro plans, dynamic DeepSeek API keys, Supabase accounts & MongoDB Atlas app logs.
            </p>
          </div>

          <button
            onClick={loadAll}
            disabled={loading}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-2xl bg-white/5 hover:bg-white/10 border border-white/10 text-sm font-medium transition-all self-start"
          >
            <RefreshCw size={15} className={loading ? "animate-spin text-sky-400" : "text-sky-400"} />
            Refresh Data
          </button>
        </div>

        <div className="flex flex-wrap gap-3 mb-8">
          <div
            className={`px-3.5 py-2 rounded-xl border text-xs flex items-center gap-2 ${
              overview?.status.supabaseConfigured
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "bg-amber-500/10 border-amber-500/30 text-amber-300"
            }`}
          >
            <Database size={14} />
            Supabase: {overview?.status.supabaseConfigured ? "Connected" : "Needs ENV"}
          </div>
          <div
            className={`px-3.5 py-2 rounded-xl border text-xs flex items-center gap-2 ${
              overview?.status.mongoConfigured
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "bg-amber-500/10 border-amber-500/30 text-amber-300"
            }`}
          >
            <Activity size={14} />
            MongoDB Logs: {overview?.status.mongoConfigured ? "Connected" : "Needs URL"}
          </div>
          <div className="px-3.5 py-2 rounded-xl border border-white/10 bg-white/5 text-xs text-white/70 flex items-center gap-2">
            <KeyRound size={14} className="text-amber-400" />
            Active DeepSeek Key:{" "}
            <span className="font-mono text-white">
              {overview?.supabase.activeApiKeyName || "Cloudflare ENV"}
            </span>
          </div>
          <div className="px-3.5 py-2 rounded-xl border border-white/10 bg-white/5 text-xs text-white/70 flex items-center gap-2">
            <Server size={14} className="text-sky-400" />
            Worker:{" "}
            <span className="font-mono text-white">{overview?.status.workerUrl}</span>
          </div>
        </div>

        {/* KPI Cards */}
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4 mb-8">
          <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
            <div className="flex items-center justify-between text-white/50 text-xs mb-2">
              <span>Users (Supabase)</span>
              <Users size={15} className="text-sky-400" />
            </div>
            <div className="text-2xl font-bold">{overview?.supabase.totalUsers ?? 0}</div>
            <div className="text-[11px] text-emerald-400 mt-1">
              {overview?.supabase.activeProSubscribers ?? 0} Pro active
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
            <div className="flex items-center justify-between text-white/50 text-xs mb-2">
              <span>Video Quota Held</span>
              <Clock size={15} className="text-amber-400" />
            </div>
            <div className="text-2xl font-bold">
              {fmtSecondsAsMin(overview?.supabase.totalSecondsBalance)}
            </div>
            <div className="text-[11px] text-white/40 mt-1 font-mono">
              {overview?.supabase.totalSecondsBalance ?? 0}s ({fmtSecondsAsMin(overview?.supabase.totalSecondsSpent)} used)
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
            <div className="flex items-center justify-between text-white/50 text-xs mb-2">
              <span>DeepSeek Calls</span>
              <Cpu size={15} className="text-violet-400" />
            </div>
            <div className="text-2xl font-bold">{overview?.supabase.totalAiRequests ?? 0}</div>
            <div className="text-[11px] text-white/40 mt-1">
              {overview?.supabase.successfulAiRequests ?? 0} ok / {overview?.supabase.failedAiRequests ?? 0} fail
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
            <div className="flex items-center justify-between text-white/50 text-xs mb-2">
              <span>DeepSeek Spend</span>
              <CreditCard size={15} className="text-emerald-400" />
            </div>
            <div className="text-2xl font-bold">
              ${(overview?.supabase.totalEstimatedCostUsd ?? 0).toFixed(4)}
            </div>
            <div className="text-[11px] text-white/40 mt-1">
              {(overview?.supabase.totalTokens ?? 0).toLocaleString()} tokens
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
            <div className="flex items-center justify-between text-white/50 text-xs mb-2">
              <span>Mongo Installs</span>
              <Smartphone size={15} className="text-cyan-400" />
            </div>
            <div className="text-2xl font-bold">{overview?.mongo.uniqueInstalls ?? 0}</div>
            <div className="text-[11px] text-white/40 mt-1">
              {overview?.mongo.totalSessions ?? 0} sessions • {overview?.mongo.totalVideosGenerated ?? 0} videos
            </div>
          </div>

          <div className="p-4 rounded-2xl bg-white/[0.03] border border-white/10">
            <div className="flex items-center justify-between text-white/50 text-xs mb-2">
              <span>App Crashes</span>
              <AlertTriangle size={15} className="text-rose-400" />
            </div>
            <div className="text-2xl font-bold text-rose-300">
              {overview?.mongo.fatalCrashes ?? 0}
            </div>
            <div className="text-[11px] text-white/40 mt-1">
              {overview?.mongo.totalErrorsAndCrashes ?? 0} total logged errors
            </div>
          </div>
        </div>

        {/* Navigation Tabs */}
        <div className="flex flex-wrap gap-2 border-b border-white/10 pb-4 mb-6">
          {(
            [
              { id: "users", label: "Users & Quotas", icon: Users },
              { id: "apikeys", label: "DeepSeek API Keys", icon: KeyRound },
              { id: "ai", label: "DeepSeek & AI Logs", icon: Cpu },
              { id: "ledger", label: "Subscriptions & Ledger", icon: CreditCard },
              { id: "telemetry", label: "App Logs (MongoDB)", icon: Activity },
              { id: "config", label: "Plans & Rules", icon: Settings },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setTab(item.id)}
                className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold transition-all ${
                  active
                    ? "bg-sky-500 text-white shadow-lg shadow-sky-500/20"
                    : "bg-white/5 text-white/60 hover:text-white hover:bg-white/10"
                }`}
              >
                <Icon size={14} />
                {item.label}
              </button>
            );
          })}
        </div>

        {/* TAB 1: USERS & QUOTAS */}
        {tab === "users" && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3 justify-between">
              <div className="relative flex-1 max-w-md">
                <Search size={15} className="absolute left-3.5 top-3 text-white/40" />
                <input
                  value={userQuery}
                  onChange={(e) => setUserQuery(e.target.value)}
                  placeholder="Search user by email, name, device, or UUID..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm focus:outline-none focus:border-sky-400"
                />
              </div>
              <div className="text-xs text-white/50 self-center">
                Showing {users.length} Supabase account(s)
              </div>
            </div>

            <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.02]">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/5 text-white/50 uppercase tracking-wider">
                  <tr>
                    <th className="p-4">User</th>
                    <th className="p-4">Provider</th>
                    <th className="p-4">Plan</th>
                    <th className="p-4">Video Time Left</th>
                    <th className="p-4">AI Calls</th>
                    <th className="p-4">Device</th>
                    <th className="p-4">Last Login</th>
                    <th className="p-4 text-right">Action</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {users.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-white/40">
                        No signed-up users found yet (make sure SQL schema is applied in Supabase).
                      </td>
                    </tr>
                  ) : (
                    users.map((u) => {
                      const isAdminEmail = pricingCfg.admin_emails.some(
                        (e) => e.toLowerCase() === (u.email || "").toLowerCase()
                      );
                      return (
                        <tr key={u.id} className="hover:bg-white/[0.03]">
                          <td className="p-4">
                            <div className="font-semibold text-white flex items-center gap-2">
                              {u.full_name || "InkMotion User"}
                              {isAdminEmail && (
                                <span className="px-1.5 py-0.5 rounded bg-amber-500/20 text-amber-300 text-[10px]">
                                  ADMIN ∞
                                </span>
                              )}
                            </div>
                            <div className="text-white/50">{u.email || u.id}</div>
                          </td>
                          <td className="p-4">
                            <span className="px-2 py-1 rounded-lg bg-white/5 border border-white/10 uppercase text-[10px]">
                              {u.auth_provider || "email"}
                            </span>
                          </td>
                          <td className="p-4">
                            <span
                              className={`px-2 py-1 rounded-lg text-[10px] font-semibold uppercase ${
                                (u.wallet?.seconds_balance ?? 0) > 0
                                  ? "bg-emerald-500/20 text-emerald-300"
                                  : "bg-white/10 text-white/70"
                              }`}
                            >
                              {u.wallet?.plan_tier || "free"} ({u.wallet?.subscription_status || "inactive"})
                            </span>
                          </td>
                          <td className="p-4 font-mono">
                            <span className="text-amber-300 font-bold">
                              {isAdminEmail ? "Unlimited" : fmtSecondsAsMin(u.wallet?.seconds_balance)}
                            </span>
                            {!isAdminEmail && (
                              <span className="text-white/40 ml-1">
                                ({u.wallet?.seconds_balance ?? 0}s)
                              </span>
                            )}
                          </td>
                          <td className="p-4 font-mono">
                            {u.ai_stats?.requests ?? 0} ({(u.ai_stats?.tokens ?? 0).toLocaleString()} tok)
                          </td>
                          <td className="p-4 text-white/60">
                            {u.device_model || "—"} {u.app_version_name ? `v${u.app_version_name}` : ""}
                          </td>
                          <td className="p-4 text-white/60">{fmtDate(u.last_login_at)}</td>
                          <td className="p-4 text-right">
                            <button
                              onClick={() => {
                                setCreditModalUser(u);
                                setSecondsDelta("900");
                                setCreditReason("Starter 15 Min pack granted by Admin");
                                setCreditPlanTier("inkmotion_pack_15m");
                                setCreditSubStatus("active");
                              }}
                              className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 font-semibold"
                            >
                              Manage
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 2: DEEPSEEK API KEYS */}
        {tab === "apikeys" && (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <form
              onSubmit={handleAddApiKey}
              className="p-6 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4 h-fit"
            >
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-amber-500/20 text-amber-300 flex items-center justify-center">
                  <Plus size={18} />
                </div>
                <div>
                  <h3 className="text-lg font-bold">Add Your DeepSeek API Key</h3>
                  <p className="text-xs text-white/50">
                    Create a key in your DeepSeek account, give it a name, and activate it live without redeploying.
                  </p>
                </div>
              </div>

              <div className="space-y-3 text-xs">
                <label className="block space-y-1.5">
                  <span className="text-white/60">Key Name</span>
                  <input
                    value={newKeyName}
                    onChange={(e) => setNewKeyName(e.target.value)}
                    placeholder="e.g. InkMotion Prod Key Dec-2026"
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 focus:outline-none focus:border-sky-400"
                  />
                </label>
                <label className="block space-y-1.5">
                  <span className="text-white/60">DeepSeek API Key (sk-...)</span>
                  <input
                    type="password"
                    value={newKeyValue}
                    onChange={(e) => setNewKeyValue(e.target.value)}
                    placeholder="sk-..."
                    required
                    className="w-full px-3.5 py-2.5 rounded-xl bg-black/50 border border-white/15 font-mono focus:outline-none focus:border-sky-400"
                  />
                </label>
              </div>

              {keyMsg && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle2 size={14} /> {keyMsg}
                </div>
              )}

              <button
                disabled={keyBusy}
                className="w-full py-3 rounded-2xl bg-sky-600 hover:bg-sky-500 font-bold text-sm flex items-center justify-center gap-2"
              >
                <KeyRound size={16} /> {keyBusy ? "Saving..." : "Save & Activate Key"}
              </button>
            </form>

            <div className="p-6 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4">
              <h3 className="text-lg font-bold">Configured DeepSeek Keys ({apiKeys.length})</h3>
              <p className="text-xs text-white/50">
                The Cloudflare Worker reads the active key from Supabase on every request. If none is marked active, it falls back to the Worker&apos;s ENV secret.
              </p>

              <div className="space-y-3">
                {apiKeys.length === 0 ? (
                  <div className="p-6 rounded-2xl bg-black/30 border border-white/5 text-center text-xs text-white/40">
                    No database keys added yet (currently using Cloudflare ENV fallback).
                  </div>
                ) : (
                  apiKeys.map((k) => (
                    <div
                      key={k.id}
                      className={`p-4 rounded-2xl border flex items-center justify-between gap-4 ${
                        k.is_active
                          ? "bg-emerald-500/10 border-emerald-500/30"
                          : "bg-black/30 border-white/10"
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-sm flex items-center gap-2">
                          {k.name}
                          {k.is_active && (
                            <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-300 text-[10px] font-bold">
                              ACTIVE LIVE
                            </span>
                          )}
                        </div>
                        <div className="font-mono text-xs text-white/50 mt-0.5">{k.masked_key}</div>
                        <div className="text-[11px] text-white/40 mt-1">
                          Added {fmtDate(k.created_at)} • Last used: {fmtDate(k.last_used_at)}
                        </div>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {!k.is_active && (
                          <button
                            onClick={() => handleKeyAction("activate", k.id)}
                            disabled={keyBusy}
                            className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 text-xs font-semibold"
                          >
                            Use This
                          </button>
                        )}
                        <button
                          onClick={() => handleKeyAction("delete", k.id)}
                          disabled={keyBusy}
                          className="p-2 rounded-lg bg-rose-500/10 hover:bg-rose-500/20 text-rose-300"
                          title="Delete key"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        )}

        {/* TAB 3: AI & DEEPSEEK LOGS */}
        {tab === "ai" && (
          <section className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.02]">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/5 text-white/50 uppercase tracking-wider">
                <tr>
                  <th className="p-4">Time</th>
                  <th className="p-4">User</th>
                  <th className="p-4">Model / Action</th>
                  <th className="p-4">Tokens</th>
                  <th className="p-4">USD Cost</th>
                  <th className="p-4">Charged</th>
                  <th className="p-4">Latency</th>
                  <th className="p-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/5">
                {aiLogs.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="p-8 text-center text-white/40">
                      No AI generation logs recorded yet.
                    </td>
                  </tr>
                ) : (
                  aiLogs.map((row) => (
                    <tr key={row.id} className="hover:bg-white/[0.03]">
                      <td className="p-4 text-white/60">{fmtDate(row.created_at)}</td>
                      <td className="p-4">{row.user?.email || row.user_id.slice(0, 8)}</td>
                      <td className="p-4">
                        <div className="font-mono text-sky-300">{row.model}</div>
                        <div className="text-white/40">
                          {row.action_type} {row.duration_preset ? `• ${row.duration_preset}` : ""}
                        </div>
                      </td>
                      <td className="p-4 font-mono">
                        {row.total_tokens.toLocaleString()} ({row.prompt_tokens}/{row.completion_tokens})
                      </td>
                      <td className="p-4 font-mono text-emerald-300">
                        ${Number(row.estimated_cost_usd || 0).toFixed(5)}
                      </td>
                      <td className="p-4 font-mono text-amber-300">
                        {row.is_admin_bypass ? "Admin (0s)" : `${row.seconds_charged}s`}
                      </td>
                      <td className="p-4 font-mono">{row.latency_ms} ms</td>
                      <td className="p-4">
                        <span
                          className={`px-2 py-1 rounded-lg text-[10px] font-semibold uppercase ${
                            row.status === "success"
                              ? "bg-emerald-500/20 text-emerald-300"
                              : row.status === "failed"
                              ? "bg-rose-500/20 text-rose-300"
                              : "bg-amber-500/20 text-amber-300"
                          }`}
                        >
                          {row.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>
        )}

        {/* TAB 4: SUBSCRIPTIONS & LEDGER */}
        {tab === "ledger" && (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="rounded-2xl border border-white/10 bg-white/[0.02] overflow-hidden">
              <div className="p-4 border-b border-white/10 font-semibold text-sm">
                Play Store / RevenueCat Subscriptions ({subscriptions.length})
              </div>
              <div className="divide-y divide-white/5 max-h-[540px] overflow-y-auto">
                {subscriptions.length === 0 ? (
                  <div className="p-8 text-center text-xs text-white/40">
                    No subscription events yet (Phase 3 RevenueCat webhook populates this).
                  </div>
                ) : (
                  subscriptions.map((s) => (
                    <div key={s.id} className="p-4 text-xs flex justify-between items-center gap-4">
                      <div>
                        <div className="font-semibold">{s.user?.email || s.user_id}</div>
                        <div className="text-white/50 font-mono">
                          {s.product_id} • {s.store}
                        </div>
                        <div className="text-white/40 mt-0.5">Expires: {fmtDate(s.expires_at)}</div>
                      </div>
                      <span className="px-2.5 py-1 rounded-lg bg-sky-500/20 text-sky-300 uppercase text-[10px] font-bold">
                        {s.status}
                      </span>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="rounded-2xl border border-white/10 bg-white/[0.02] overflow-hidden">
              <div className="p-4 border-b border-white/10 font-semibold text-sm">
                Seconds Quota Ledger ({ledger.length})
              </div>
              <div className="divide-y divide-white/5 max-h-[540px] overflow-y-auto">
                {ledger.length === 0 ? (
                  <div className="p-8 text-center text-xs text-white/40">
                    No quota transactions yet.
                  </div>
                ) : (
                  ledger.map((l) => (
                    <div key={l.id} className="p-4 text-xs flex justify-between items-center gap-4">
                      <div>
                        <div className="font-semibold">
                          {l.user?.email || l.user_id.slice(0, 8)} •{" "}
                          <span className="font-mono text-white/60">{l.tx_type}</span>
                        </div>
                        <div className="text-white/50">{l.description || "—"}</div>
                        <div className="text-white/30 mt-0.5">{fmtDate(l.created_at)}</div>
                      </div>
                      <div className="text-right font-mono">
                        <div className={l.delta_seconds >= 0 ? "text-emerald-400 font-bold" : "text-rose-400 font-bold"}>
                          {l.delta_seconds >= 0 ? `+${l.delta_seconds}s` : `${l.delta_seconds}s`}
                        </div>
                        <div className="text-white/40 text-[10px]">
                          Bal: {fmtSecondsAsMin(l.balance_after_seconds)}
                        </div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        )}

        {/* TAB 5: MONGODB ATLAS TELEMETRY */}
        {tab === "telemetry" && (
          <section className="space-y-4">
            <div className="flex flex-col sm:flex-row gap-3">
              <div className="relative flex-1 max-w-md">
                <Search size={15} className="absolute left-3.5 top-3 text-white/40" />
                <input
                  value={telemetryQuery}
                  onChange={(e) => setTelemetryQuery(e.target.value)}
                  placeholder="Search device model, email, installId..."
                  className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm focus:outline-none focus:border-sky-400"
                />
              </div>
              <input
                value={telemetryMonth}
                onChange={(e) => setTelemetryMonth(e.target.value)}
                placeholder="Month (e.g. 2026-12)"
                className="px-4 py-2.5 rounded-xl bg-white/5 border border-white/10 text-sm focus:outline-none focus:border-sky-400 max-w-[180px]"
              />
            </div>

            <div className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.02]">
              <table className="w-full text-left text-xs">
                <thead className="bg-white/5 text-white/50 uppercase tracking-wider">
                  <tr>
                    <th className="p-4">Month / Synced</th>
                    <th className="p-4">Identity</th>
                    <th className="p-4">Device</th>
                    <th className="p-4">Sessions</th>
                    <th className="p-4">Videos / Exports</th>
                    <th className="p-4">Env (Bat / Bright)</th>
                    <th className="p-4">Errors</th>
                    <th className="p-4 text-right">Inspect</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/5">
                  {telemetry.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="p-8 text-center text-white/40">
                        No monthly_logs found in MongoDB Atlas yet.
                      </td>
                    </tr>
                  ) : (
                    telemetry.map((doc) => {
                      const errCount = doc.errorAndCrashLogs?.length || 0;
                      const fatalCount =
                        doc.errorAndCrashLogs?.filter((e) => e.isFatalCrash).length || 0;
                      return (
                        <tr key={doc._id} className="hover:bg-white/[0.03]">
                          <td className="p-4">
                            <div className="font-mono font-bold text-sky-300">{doc.monthKey || "—"}</div>
                            <div className="text-white/40">{fmtDate(doc.syncedAtMs)}</div>
                          </td>
                          <td className="p-4">
                            <div className="font-semibold">
                              {doc.identity?.clerkUserEmail || doc.identity?.clerkFullName || "Guest"}
                            </div>
                            <div className="font-mono text-[10px] text-white/40">
                              {doc.identity?.installId?.slice(0, 14)}...
                            </div>
                          </td>
                          <td className="p-4">
                            <div>{doc.device?.deviceModel || "—"}</div>
                            <div className="text-white/40">
                              {doc.device?.androidVersion} • v{doc.device?.appVersionName}
                            </div>
                          </td>
                          <td className="p-4 font-mono">
                            {doc.sessionMetrics?.sessionCount ?? 0} opens
                            <div className="text-white/40">
                              avg {Math.round((doc.sessionMetrics?.avgSessionDurationMs ?? 0) / 1000)}s
                            </div>
                          </td>
                          <td className="p-4 font-mono">
                            {doc.appWorkingStats?.videosGenerated ?? 0} videos
                            <div className="text-white/40">
                              {doc.storageAndPermissions?.fileSavingStats?.exportSuccesses ?? 0}/
                              {doc.storageAndPermissions?.fileSavingStats?.exportAttempts ?? 0} exports
                            </div>
                          </td>
                          <td className="p-4 font-mono">
                            {doc.environment?.avgBatteryPercent ?? -1}% /{" "}
                            {doc.environment?.avgBrightnessPercent ?? -1}%
                          </td>
                          <td className="p-4">
                            {errCount > 0 ? (
                              <span className="px-2 py-1 rounded-lg bg-rose-500/20 text-rose-300 font-semibold">
                                {fatalCount} fatal / {errCount} err
                              </span>
                            ) : (
                              <span className="text-emerald-400">Clean</span>
                            )}
                          </td>
                          <td className="p-4 text-right">
                            <button
                              onClick={() => setSelectedTelemetry(doc)}
                              className="px-3 py-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-white font-semibold"
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {/* TAB 6: PLANS & RULES */}
        {tab === "config" && (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-3xl bg-white/[0.03] border border-white/10 space-y-5">
              <h3 className="text-lg font-bold">Plans, Quota Rules & Admin Bypass</h3>
              <div className="grid grid-cols-2 gap-4 text-xs">
                <label className="space-y-1.5">
                  <span className="text-white/60">Min Video Charge (Seconds)</span>
                  <input
                    type="number"
                    value={pricingCfg.min_video_charge_seconds}
                    onChange={(e) =>
                      setPricingCfg({ ...pricingCfg, min_video_charge_seconds: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-black/40 border border-white/10"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-white/60">Chat Charge (Seconds)</span>
                  <input
                    type="number"
                    value={pricingCfg.chat_charge_seconds}
                    onChange={(e) =>
                      setPricingCfg({ ...pricingCfg, chat_charge_seconds: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-black/40 border border-white/10"
                  />
                </label>
                <label className="space-y-1.5 col-span-2">
                  <span className="text-white/60">Full Unlimited Access Admin Emails (comma-separated)</span>
                  <input
                    value={adminEmailsText}
                    onChange={(e) => setAdminEmailsText(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-black/40 border border-white/10 font-mono"
                  />
                </label>
              </div>

              <div className="space-y-3">
                <div className="text-xs font-bold uppercase text-white/50">
                  Subscription Packs (Display: Min/Hr • Backend: Seconds)
                </div>
                {pricingCfg.plans.map((plan, idx) => (
                  <div
                    key={plan.id}
                    className="grid grid-cols-4 gap-2 p-3 rounded-xl bg-black/30 border border-white/10 text-xs"
                  >
                    <input
                      value={plan.display_duration}
                      onChange={(e) => {
                        const next = [...pricingCfg.plans];
                        next[idx] = { ...plan, display_duration: e.target.value };
                        setPricingCfg({ ...pricingCfg, plans: next });
                      }}
                      placeholder="15 Minutes"
                      className="px-2.5 py-2 rounded-lg bg-black/50 border border-white/10"
                    />
                    <input
                      type="number"
                      value={plan.price_inr}
                      onChange={(e) => {
                        const next = [...pricingCfg.plans];
                        next[idx] = { ...plan, price_inr: Number(e.target.value) };
                        setPricingCfg({ ...pricingCfg, plans: next });
                      }}
                      placeholder="₹ Price"
                      className="px-2.5 py-2 rounded-lg bg-black/50 border border-white/10"
                    />
                    <input
                      type="number"
                      value={plan.seconds}
                      onChange={(e) => {
                        const next = [...pricingCfg.plans];
                        next[idx] = { ...plan, seconds: Number(e.target.value) };
                        setPricingCfg({ ...pricingCfg, plans: next });
                      }}
                      placeholder="Seconds"
                      className="px-2.5 py-2 rounded-lg bg-black/50 border border-white/10 font-mono"
                    />
                    <div className="self-center text-[11px] font-mono text-white/50 truncate">
                      {plan.id}
                    </div>
                  </div>
                ))}
              </div>

              <label className="flex items-center justify-between p-4 rounded-2xl bg-black/30 border border-white/10 cursor-pointer">
                <div>
                  <div className="text-sm font-semibold">Cloud DeepSeek Enabled</div>
                  <div className="text-xs text-white/50">Global toggle for Worker DeepSeek proxy</div>
                </div>
                <input
                  type="checkbox"
                  checked={pricingCfg.deepseek_enabled}
                  onChange={(e) =>
                    setPricingCfg({ ...pricingCfg, deepseek_enabled: e.target.checked })
                  }
                  className="w-5 h-5 accent-sky-500"
                />
              </label>

              {configMsg && (
                <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/30 text-emerald-300 text-xs flex items-center gap-2">
                  <CheckCircle2 size={14} /> {configMsg}
                </div>
              )}

              <button
                onClick={handleSaveConfig}
                disabled={savingConfig}
                className="w-full py-3 rounded-2xl bg-sky-600 hover:bg-sky-500 font-bold text-sm flex items-center justify-center gap-2 transition-all"
              >
                <Save size={16} /> {savingConfig ? "Saving..." : "Save Plans & Rules"}
              </button>
            </div>

            <div className="p-6 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4 text-xs leading-relaxed text-white/70">
              <h3 className="text-lg font-bold text-white">Model & Billing Rules Summary</h3>
              <p>
                • <strong className="text-white">Gemma 4 E2B (Offline):</strong> Always 100% Free & Unlimited (0s deducted).
              </p>
              <p>
                • <strong className="text-white">DeepSeek Flash (Cloud):</strong> Requires an active video seconds pack (₹49 / 15m = 900s, ₹99 / 35m = 2,100s, ₹149 / 1hr = 3,600s).
              </p>
              <p>
                • <strong className="text-white">Minimum 60s Rule:</strong> Every DeepSeek video generation (including retries & edits) deducts at least <code className="text-sky-300">60 seconds</code> so 30s Shorts cannot drain system prompt tokens.
              </p>
              <p>
                • <strong className="text-white">Admin Full Access:</strong> Emails in <code className="text-sky-300">admin_emails</code> (currently <code className="text-amber-300">{adminEmailsText}</code>) bypass quota deduction with unlimited DeepSeek access.
              </p>
              <p>
                • <strong className="text-white">Dynamic DeepSeek Keys:</strong> Add & activate your own DeepSeek keys anytime in the <strong className="text-white">DeepSeek API Keys</strong> tab—no Worker redeploy needed.
              </p>
            </div>
          </section>
        )}
      </main>

      {/* Seconds / Plan Management Modal */}
      {creditModalUser && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleAdjustSeconds}
            className="w-full max-w-md p-6 rounded-3xl bg-[#0e1015] border border-white/15 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Manage Video Seconds</h3>
              <button type="button" onClick={() => setCreditModalUser(null)} className="text-white/50 hover:text-white">
                <X size={18} />
              </button>
            </div>
            <div className="text-xs text-white/60">
              {creditModalUser.full_name || "User"} ({creditModalUser.email || creditModalUser.id})
              <br />
              Current Quota:{" "}
              <span className="text-amber-300 font-bold">
                {fmtSecondsAsMin(creditModalUser.wallet?.seconds_balance)} ({creditModalUser.wallet?.seconds_balance ?? 0}s)
              </span>
            </div>

            <div className="grid grid-cols-3 gap-2 text-xs">
              {[
                { label: "+15m (₹49)", sec: "900", tier: "inkmotion_pack_15m" },
                { label: "+35m (₹99)", sec: "2100", tier: "inkmotion_pack_35m" },
                { label: "+1 Hr (₹149)", sec: "3600", tier: "inkmotion_pack_60m" },
              ].map((preset) => (
                <button
                  key={preset.tier}
                  type="button"
                  onClick={() => {
                    setSecondsDelta(preset.sec);
                    setCreditPlanTier(preset.tier);
                    setCreditSubStatus("active");
                    setCreditReason(`Admin granted ${preset.label}`);
                  }}
                  className="py-2 px-2 rounded-xl bg-sky-500/15 hover:bg-sky-500/25 border border-sky-500/30 text-sky-300 font-semibold"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-white/60">Seconds Delta (+ to grant, - to deduct)</span>
                <input
                  type="number"
                  value={secondsDelta}
                  onChange={(e) => setSecondsDelta(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-black/50 border border-white/15 font-mono"
                />
              </label>
              <label className="block space-y-1">
                <span className="text-white/60">Reason / Audit Note</span>
                <input
                  value={creditReason}
                  onChange={(e) => setCreditReason(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-black/50 border border-white/15"
                />
              </label>
              <div className="grid grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-white/60">Plan Tier</span>
                  <select
                    value={creditPlanTier}
                    onChange={(e) => setCreditPlanTier(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-black/50 border border-white/15"
                  >
                    <option value="">Keep current</option>
                    <option value="free">free</option>
                    <option value="inkmotion_pack_15m">inkmotion_pack_15m</option>
                    <option value="inkmotion_pack_35m">inkmotion_pack_35m</option>
                    <option value="inkmotion_pack_60m">inkmotion_pack_60m</option>
                  </select>
                </label>
                <label className="block space-y-1">
                  <span className="text-white/60">Sub Status</span>
                  <select
                    value={creditSubStatus}
                    onChange={(e) => setCreditSubStatus(e.target.value)}
                    className="w-full px-3 py-2.5 rounded-xl bg-black/50 border border-white/15"
                  >
                    <option value="">Keep current</option>
                    <option value="inactive">inactive</option>
                    <option value="active">active</option>
                    <option value="cancelled">cancelled</option>
                    <option value="expired">expired</option>
                  </select>
                </label>
              </div>
            </div>
            <button
              disabled={adjustingCredits}
              className="w-full py-3 rounded-xl bg-sky-600 hover:bg-sky-500 font-bold text-sm"
            >
              {adjustingCredits ? "Applying..." : "Apply Update"}
            </button>
          </form>
        </div>
      )}

      {/* Telemetry Inspector Modal */}
      {selectedTelemetry && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-2xl max-h-[85vh] overflow-y-auto p-6 rounded-3xl bg-[#0e1015] border border-white/15 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-lg font-bold">Monthly Telemetry Inspector</h3>
                <p className="text-xs text-white/50 font-mono">{selectedTelemetry._id}</p>
              </div>
              <button onClick={() => setSelectedTelemetry(null)} className="text-white/50 hover:text-white">
                <X size={18} />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="p-3 rounded-xl bg-white/5">
                <div className="text-white/40">Device & OS</div>
                <div className="font-semibold mt-0.5">{selectedTelemetry.device?.deviceModel}</div>
                <div className="text-white/60">{selectedTelemetry.device?.androidVersion}</div>
              </div>
              <div className="p-3 rounded-xl bg-white/5">
                <div className="text-white/40">Locale / Timezone</div>
                <div className="font-semibold mt-0.5">
                  {selectedTelemetry.environment?.latestLocation?.timezone || "—"}
                </div>
                <div className="text-white/60">
                  {selectedTelemetry.environment?.latestLocation?.locale || "—"}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase text-white/50">
                Errors & Crashes ({selectedTelemetry.errorAndCrashLogs?.length || 0})
              </div>
              {(selectedTelemetry.errorAndCrashLogs || []).length === 0 ? (
                <div className="p-3 rounded-xl bg-emerald-500/10 text-emerald-300 text-xs">
                  No errors or crashes logged for this month.
                </div>
              ) : (
                <div className="space-y-2 max-h-48 overflow-y-auto">
                  {selectedTelemetry.errorAndCrashLogs?.map((err, i) => (
                    <div key={i} className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/20 text-xs">
                      <div className="font-bold text-rose-300">
                        {err.isFatalCrash ? "[FATAL] " : "[ERR] "} {err.source}
                      </div>
                      <div className="text-white/80 mt-0.5">{err.message}</div>
                      {err.stackTraceSnippet && (
                        <pre className="mt-1 text-[10px] text-white/50 overflow-x-auto">
                          {err.stackTraceSnippet}
                        </pre>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="space-y-2">
              <div className="text-xs font-bold uppercase text-white/50">
                Recent Activity ({selectedTelemetry.activityLogs?.length || 0})
              </div>
              <div className="space-y-1 max-h-48 overflow-y-auto">
                {(selectedTelemetry.activityLogs || []).slice(-30).reverse().map((act, i) => (
                  <div key={i} className="p-2 rounded-lg bg-white/5 text-[11px] flex justify-between gap-3">
                    <span>
                      <span className="font-mono text-sky-300">{act.action}</span>{" "}
                      <span className="text-white/60">{act.details}</span>
                    </span>
                    <span className="text-white/40 shrink-0">{fmtDate(act.timestampMs)}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      <Footer />
    </div>
  );
}
