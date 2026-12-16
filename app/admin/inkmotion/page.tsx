"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  Activity,
  AlertTriangle,
  ArrowLeft,
  CheckCircle2,
  Coins,
  Cpu,
  CreditCard,
  Database,
  RefreshCw,
  Save,
  Search,
  Server,
  Settings,
  Smartphone,
  Sparkles,
  Users,
  X,
} from "lucide-react";
import Navbar from "@/components/ui/Navbar";
import Footer from "@/components/ui/Footer";

type TabId = "users" | "ai" | "ledger" | "telemetry" | "config";

interface OverviewData {
  status: {
    supabaseConfigured: boolean;
    mongoConfigured: boolean;
    workerUrl: string;
  };
  supabase: {
    totalUsers: number;
    activeProSubscribers: number;
    totalCreditsBalance: number;
    totalCreditsSpent: number;
    totalAiRequests: number;
    successfulAiRequests: number;
    failedAiRequests: number;
    totalTokens: number;
    totalEstimatedCostUsd: number;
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
  avatar_url?: string | null;
  auth_provider?: string | null;
  device_model?: string | null;
  android_version?: string | null;
  app_version_name?: string | null;
  last_login_at?: string | null;
  created_at?: string | null;
  wallet?: {
    credits_balance: number;
    reserved_credits: number;
    lifetime_granted: number;
    lifetime_spent: number;
    plan_tier: string;
    subscription_status: string;
    subscription_expires_at?: string | null;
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
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  estimated_cost_usd: number;
  credits_charged: number;
  latency_ms: number;
  status: string;
  error_message?: string | null;
  created_at: string;
  user?: { email?: string | null; full_name?: string | null } | null;
}

interface LedgerRow {
  id: string;
  user_id: string;
  delta: number;
  balance_after: number;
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
  purchased_at?: string | null;
  expires_at?: string | null;
  updated_at: string;
  user?: { email?: string | null; full_name?: string | null } | null;
}

interface MongoTelemetryDoc {
  _id: string;
  monthKey?: string;
  syncedAtMs?: number;
  identity?: {
    installId?: string;
    clerkUserId?: string;
    clerkUserEmail?: string;
    clerkFullName?: string;
    authMethod?: string;
  };
  device?: {
    deviceModel?: string;
    androidVersion?: string;
    appVersionName?: string;
    appVersionCode?: number;
  };
  sessionMetrics?: {
    sessionCount?: number;
    totalOpenDurationMs?: number;
    avgSessionDurationMs?: number;
  };
  environment?: {
    avgBatteryPercent?: number;
    avgBrightnessPercent?: number;
    latestLocation?: { timezone?: string; locale?: string; status?: string };
  };
  storageAndPermissions?: {
    fileSavingStats?: {
      exportAttempts?: number;
      exportSuccesses?: number;
      exportFailures?: number;
      savingSuccessRatePercent?: number;
      avgExportDurationMs?: number;
    };
  };
  appWorkingStats?: {
    videosGenerated?: number;
    chatReplies?: number;
    demosLoaded?: number;
    retriesCount?: number;
    avgGenerationLatencyMs?: number;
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
  if (!val) return "â€”";
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) return "â€”";
  return d.toLocaleString("en-IN", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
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

  const [telemetry, setTelemetry] = useState<MongoTelemetryDoc[]>([]);
  const [telemetryQuery, setTelemetryQuery] = useState("");
  const [telemetryMonth, setTelemetryMonth] = useState("");
  const [selectedTelemetry, setSelectedTelemetry] = useState<MongoTelemetryDoc | null>(null);

  const [pricingCfg, setPricingCfg] = useState({
    welcome_bonus_credits: 100,
    reserve_story_credits: 15,
    reserve_chat_credits: 3,
    credits_per_1k_tokens: 2,
    deepseek_enabled: true,
    pro_monthly_credits: 1500,
    pro_monthly_product_id: "inkmotion_pro_monthly",
    pack_10m_credits: 600,
    pack_10m_product_id: "credits_pack_10m",
  });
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
  const [creditDelta, setCreditDelta] = useState("100");
  const [creditReason, setCreditReason] = useState("Admin promotional bonus");
  const [creditPlanTier, setCreditPlanTier] = useState("");
  const [creditSubStatus, setCreditSubStatus] = useState("");
  const [adjustingCredits, setAdjustingCredits] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    try {
      const [ovRes, uRes, aiRes, telRes, cfgRes] = await Promise.all([
        fetch("/api/admin/inkmotion/overview"),
        fetch(`/api/admin/inkmotion/users?q=${encodeURIComponent(userQuery)}`),
        fetch("/api/admin/inkmotion/ai-logs"),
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
      if (telRes.ok) {
        const tData = await telRes.json();
        setTelemetry(tData.logs || []);
      }
      if (cfgRes.ok) {
        const cData = await cfgRes.json();
        if (cData.config?.pricing) setPricingCfg((p) => ({ ...p, ...cData.config.pricing }));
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

  const handleAdjustCredits = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!creditModalUser) return;
    setAdjustingCredits(true);
    try {
      const res = await fetch("/api/admin/inkmotion/credits", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          userId: creditModalUser.id,
          amount: Number(creditDelta) || 0,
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

  const handleSaveConfig = async () => {
    setSavingConfig(true);
    setConfigMsg(null);
    try {
      await Promise.all([
        fetch("/api/admin/inkmotion/config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key: "pricing", value: pricingCfg }),
        }),
        fetch("/api/admin/inkmotion/config", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ key: "app_release", value: releaseCfg }),
        }),
      ]);
      setConfigMsg("Configuration saved to Supabase.");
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
              Supabase user accounts, wallets, DeepSeek proxy usage, subscriptions, and MongoDB Atlas app logs.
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
            Supabase (Auth, Wallets, AI):{" "}
            {overview?.status.supabaseConfigured ? "Connected" : "Needs ENV Setup"}
          </div>
          <div
            className={`px-3.5 py-2 rounded-xl border text-xs flex items-center gap-2 ${
              overview?.status.mongoConfigured
                ? "bg-emerald-500/10 border-emerald-500/30 text-emerald-300"
                : "bg-amber-500/10 border-amber-500/30 text-amber-300"
            }`}
          >
            <Activity size={14} />
            MongoDB Atlas (Monthly App Logs):{" "}
            {overview?.status.mongoConfigured ? "Connected" : "Needs INKMOTION_MONGODB_URL"}
          </div>
          <div className="px-3.5 py-2 rounded-xl border border-white/10 bg-white/5 text-xs text-white/70 flex items-center gap-2">
            <Server size={14} className="text-sky-400" />
            Worker Proxy:{" "}
            <span className="font-mono text-white">
              {overview?.status.workerUrl || "https://inkmotion-api.primadex-online.workers.dev"}
            </span>
          </div>
        </div>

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
              <span>Credits Held</span>
              <Coins size={15} className="text-amber-400" />
            </div>
            <div className="text-2xl font-bold">
              {(overview?.supabase.totalCreditsBalance ?? 0).toLocaleString()}
            </div>
            <div className="text-[11px] text-white/40 mt-1">
              {(overview?.supabase.totalCreditsSpent ?? 0).toLocaleString()} spent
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
              {overview?.mongo.totalSessions ?? 0} sessions â€¢ {overview?.mongo.totalVideosGenerated ?? 0} videos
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

        <div className="flex flex-wrap gap-2 border-b border-white/10 pb-4 mb-6">
          {(
            [
              { id: "users", label: "Users & Wallets", icon: Users },
              { id: "ai", label: "DeepSeek & AI Logs", icon: Cpu },
              { id: "ledger", label: "Subscriptions & Ledger", icon: CreditCard },
              { id: "telemetry", label: "App Logs (MongoDB)", icon: Activity },
              { id: "config", label: "Config & Setup", icon: Settings },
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
                    <th className="p-4">Credits</th>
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
                        {overview?.status.supabaseConfigured
                          ? "No signed-up users found yet."
                          : "Configure SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in .env to view Supabase users."}
                      </td>
                    </tr>
                  ) : (
                    users.map((u) => (
                      <tr key={u.id} className="hover:bg-white/[0.03]">
                        <td className="p-4">
                          <div className="font-semibold text-white">{u.full_name || "InkMotion User"}</div>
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
                              u.wallet?.plan_tier === "pro_monthly"
                                ? "bg-emerald-500/20 text-emerald-300"
                                : "bg-white/10 text-white/70"
                            }`}
                          >
                            {u.wallet?.plan_tier || "free"} ({u.wallet?.subscription_status || "inactive"})
                          </span>
                        </td>
                        <td className="p-4 font-mono">
                          <span className="text-amber-300 font-bold">
                            {u.wallet?.credits_balance ?? 0}
                          </span>
                          <span className="text-white/40 ml-1">
                            (spent {u.wallet?.lifetime_spent ?? 0})
                          </span>
                        </td>
                        <td className="p-4 font-mono">
                          {u.ai_stats?.requests ?? 0} ({(u.ai_stats?.tokens ?? 0).toLocaleString()} tok)
                        </td>
                        <td className="p-4 text-white/60">
                          {u.device_model || "â€”"} {u.app_version_name ? `v${u.app_version_name}` : ""}
                        </td>
                        <td className="p-4 text-white/60">{fmtDate(u.last_login_at)}</td>
                        <td className="p-4 text-right">
                          <button
                            onClick={() => {
                              setCreditModalUser(u);
                              setCreditDelta("100");
                              setCreditReason("Admin promotional bonus");
                              setCreditPlanTier(u.wallet?.plan_tier || "");
                              setCreditSubStatus(u.wallet?.subscription_status || "");
                            }}
                            className="px-3 py-1.5 rounded-lg bg-sky-500/20 hover:bg-sky-500/30 text-sky-300 font-semibold"
                          >
                            Manage
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        )}

        {tab === "ai" && (
          <section className="overflow-x-auto rounded-2xl border border-white/10 bg-white/[0.02]">
            <table className="w-full text-left text-xs">
              <thead className="bg-white/5 text-white/50 uppercase tracking-wider">
                <tr>
                  <th className="p-4">Time</th>
                  <th className="p-4">User</th>
                  <th className="p-4">Model / Action</th>
                  <th className="p-4">Tokens (In / Out)</th>
                  <th className="p-4">USD Cost</th>
                  <th className="p-4">Credits</th>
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
                          {row.action_type} {row.duration_preset ? `â€¢ ${row.duration_preset}` : ""}
                        </div>
                      </td>
                      <td className="p-4 font-mono">
                        {row.total_tokens.toLocaleString()} ({row.prompt_tokens}/{row.completion_tokens})
                      </td>
                      <td className="p-4 font-mono text-emerald-300">
                        ${Number(row.estimated_cost_usd || 0).toFixed(5)}
                      </td>
                      <td className="p-4 font-mono text-amber-300">{row.credits_charged}</td>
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
                        {row.error_message && (
                          <div className="text-[10px] text-rose-300 mt-1 max-w-xs truncate">
                            {row.error_message}
                          </div>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </section>
        )}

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
                          {s.product_id} â€¢ {s.store}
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
                Credit Ledger Audit Trail ({ledger.length})
              </div>
              <div className="divide-y divide-white/5 max-h-[540px] overflow-y-auto">
                {ledger.length === 0 ? (
                  <div className="p-8 text-center text-xs text-white/40">
                    No credit transactions yet.
                  </div>
                ) : (
                  ledger.map((l) => (
                    <div key={l.id} className="p-4 text-xs flex justify-between items-center gap-4">
                      <div>
                        <div className="font-semibold">
                          {l.user?.email || l.user_id.slice(0, 8)} â€¢{" "}
                          <span className="font-mono text-white/60">{l.tx_type}</span>
                        </div>
                        <div className="text-white/50">{l.description || "â€”"}</div>
                        <div className="text-white/30 mt-0.5">{fmtDate(l.created_at)}</div>
                      </div>
                      <div className="text-right font-mono">
                        <div className={l.delta >= 0 ? "text-emerald-400 font-bold" : "text-rose-400 font-bold"}>
                          {l.delta >= 0 ? `+${l.delta}` : l.delta}
                        </div>
                        <div className="text-white/40 text-[10px]">Bal: {l.balance_after}</div>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          </section>
        )}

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
                        {overview?.status.mongoConfigured
                          ? "No monthly_logs found in MongoDB Atlas."
                          : "Add INKMOTION_MONGODB_URL to .env.local to view MongoDB Atlas app logs."}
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
                            <div className="font-mono font-bold text-sky-300">{doc.monthKey || "â€”"}</div>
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
                            <div>{doc.device?.deviceModel || "â€”"}</div>
                            <div className="text-white/40">
                              {doc.device?.androidVersion} â€¢ v{doc.device?.appVersionName}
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

        {tab === "config" && (
          <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div className="p-6 rounded-3xl bg-white/[0.03] border border-white/10 space-y-5">
              <h3 className="text-lg font-bold">Supabase Remote Pricing & Credits</h3>
              <div className="grid grid-cols-2 gap-4 text-xs">
                <label className="space-y-1.5">
                  <span className="text-white/60">Welcome Bonus Credits</span>
                  <input
                    type="number"
                    value={pricingCfg.welcome_bonus_credits}
                    onChange={(e) =>
                      setPricingCfg({ ...pricingCfg, welcome_bonus_credits: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-black/40 border border-white/10"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-white/60">Reserve / Story</span>
                  <input
                    type="number"
                    value={pricingCfg.reserve_story_credits}
                    onChange={(e) =>
                      setPricingCfg({ ...pricingCfg, reserve_story_credits: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-black/40 border border-white/10"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-white/60">Reserve / Chat</span>
                  <input
                    type="number"
                    value={pricingCfg.reserve_chat_credits}
                    onChange={(e) =>
                      setPricingCfg({ ...pricingCfg, reserve_chat_credits: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-black/40 border border-white/10"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-white/60">Credits / 1k Tokens</span>
                  <input
                    type="number"
                    value={pricingCfg.credits_per_1k_tokens}
                    onChange={(e) =>
                      setPricingCfg({ ...pricingCfg, credits_per_1k_tokens: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-black/40 border border-white/10"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-white/60">Pro Monthly Credits</span>
                  <input
                    type="number"
                    value={pricingCfg.pro_monthly_credits}
                    onChange={(e) =>
                      setPricingCfg({ ...pricingCfg, pro_monthly_credits: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-black/40 border border-white/10"
                  />
                </label>
                <label className="space-y-1.5">
                  <span className="text-white/60">10M Pack Credits</span>
                  <input
                    type="number"
                    value={pricingCfg.pack_10m_credits}
                    onChange={(e) =>
                      setPricingCfg({ ...pricingCfg, pack_10m_credits: Number(e.target.value) })
                    }
                    className="w-full px-3 py-2.5 rounded-xl bg-black/40 border border-white/10"
                  />
                </label>
              </div>

              <label className="flex items-center justify-between p-4 rounded-2xl bg-black/30 border border-white/10 cursor-pointer">
                <div>
                  <div className="text-sm font-semibold">Cloud DeepSeek Enabled</div>
                  <div className="text-xs text-white/50">Kill switch for inkmotion-api.primadex-online.workers.dev DeepSeek proxy</div>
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

              <div className="pt-2 border-t border-white/10 space-y-3 text-xs">
                <div className="font-semibold text-sm">App Release Controls</div>
                <div className="grid grid-cols-2 gap-3">
                  <input
                    type="number"
                    value={releaseCfg.min_version_code}
                    onChange={(e) =>
                      setReleaseCfg({ ...releaseCfg, min_version_code: Number(e.target.value) })
                    }
                    placeholder="Min Version Code"
                    className="px-3 py-2.5 rounded-xl bg-black/40 border border-white/10"
                  />
                  <input
                    value={releaseCfg.latest_version_name}
                    onChange={(e) =>
                      setReleaseCfg({ ...releaseCfg, latest_version_name: e.target.value })
                    }
                    placeholder="Latest Version Name"
                    className="px-3 py-2.5 rounded-xl bg-black/40 border border-white/10"
                  />
                </div>
                <input
                  value={releaseCfg.notice}
                  onChange={(e) => setReleaseCfg({ ...releaseCfg, notice: e.target.value })}
                  placeholder="Optional maintenance or promo banner text..."
                  className="w-full px-3 py-2.5 rounded-xl bg-black/40 border border-white/10"
                />
              </div>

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
                <Save size={16} /> {savingConfig ? "Saving..." : "Save InkMotion Config"}
              </button>
            </div>

            <div className="p-6 rounded-3xl bg-white/[0.03] border border-white/10 space-y-4 text-xs leading-relaxed text-white/70">
              <h3 className="text-lg font-bold text-white">Phase 1 Architecture Checklist</h3>
              <p>
                1. Run <code className="text-sky-300">supabase/inkmotion_schema.sql</code> in your Supabase SQL Editor (Mumbai region) and enable Google OAuth provider in Supabase Authentication.
              </p>
              <p>
                2. Add these environment variables to Primadex Website (<code className="text-sky-300">.env.local</code> / Vercel):
              </p>
              <pre className="p-3 rounded-xl bg-black/60 border border-white/10 text-[11px] overflow-x-auto text-emerald-300">
{`SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_SERVICE_ROLE_KEY=eyJ...
INKMOTION_MONGODB_URL=mongodb+srv://...
INKMOTION_WORKER_URL=https://inkmotion-api.primadex-online.workers.dev`}
              </pre>
              <p>
                3. Deploy the Cloudflare Worker from <code className="text-sky-300">workers/inkmotion-api</code> with <code className="text-sky-300">wrangler secret put DEEPSEEK_API_KEY</code> and bind custom domain <code className="text-sky-300">inkmotion-api.primadex-online.workers.dev</code>.
              </p>
              <p>
                4. Keep <code className="text-sky-300">MONGODB_CLUSTER_INKMOTION_LOG_URL</code> in the Android app&apos;s <code className="text-sky-300">.env</code> for monthly telemetry logs, and add <code className="text-sky-300">SUPABASE_URL</code>, <code className="text-sky-300">SUPABASE_ANON_KEY</code>, and <code className="text-sky-300">INKMOTION_API_BASE_URL</code>.
              </p>
            </div>
          </section>
        )}
      </main>

      {creditModalUser && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleAdjustCredits}
            className="w-full max-w-md p-6 rounded-3xl bg-[#0e1015] border border-white/15 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-lg font-bold">Manage User Wallet</h3>
              <button type="button" onClick={() => setCreditModalUser(null)} className="text-white/50 hover:text-white">
                <X size={18} />
              </button>
            </div>
            <div className="text-xs text-white/60">
              {creditModalUser.full_name || "User"} ({creditModalUser.email || creditModalUser.id})
              <br />
              Current Balance:{" "}
              <span className="text-amber-300 font-bold">
                {creditModalUser.wallet?.credits_balance ?? 0} credits
              </span>
            </div>
            <div className="space-y-3 text-xs">
              <label className="block space-y-1">
                <span className="text-white/60">Credits Delta (+ to grant, - to deduct)</span>
                <input
                  type="number"
                  value={creditDelta}
                  onChange={(e) => setCreditDelta(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-black/50 border border-white/15"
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
                    <option value="pro_monthly">pro_monthly</option>
                    <option value="credit_pack">credit_pack</option>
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
                  {selectedTelemetry.environment?.latestLocation?.timezone || "â€”"}
                </div>
                <div className="text-white/60">
                  {selectedTelemetry.environment?.latestLocation?.locale || "â€”"}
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

