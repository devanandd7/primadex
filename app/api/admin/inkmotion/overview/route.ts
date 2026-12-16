import { NextResponse } from "next/server";
import { requirePrimadexAdmin } from "@/lib/inkmotion-admin-auth";
import { getSupabaseAdminConfig, supabaseAdminRest } from "@/lib/supabase-inkmotion";
import { getInkMotionMongoClient, isInkMotionMongoConfigured } from "@/lib/mongodb-inkmotion";

export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await requirePrimadexAdmin();
  if (!gate.authorized) return gate.response;

  const supaCfg = getSupabaseAdminConfig();
  const mongoConfigured = isInkMotionMongoConfigured();

  const supabaseStats = {
    totalUsers: 0,
    activeProSubscribers: 0,
    totalSecondsBalance: 0,
    totalSecondsSpent: 0,
    totalAiRequests: 0,
    successfulAiRequests: 0,
    failedAiRequests: 0,
    totalTokens: 0,
    totalEstimatedCostUsd: 0,
    activeApiKeyName: null as string | null,
    error: null as string | null,
  };

  if (supaCfg.configured) {
    const [profilesRes, walletsRes, aiRes, keysRes] = await Promise.all([
      supabaseAdminRest<Array<{ id: string }>>("user_profiles?select=id"),
      supabaseAdminRest<
        Array<{
          seconds_balance: number;
          lifetime_seconds_spent: number;
          subscription_status: string;
          plan_tier: string;
        }>
      >("user_wallets?select=seconds_balance,lifetime_seconds_spent,subscription_status,plan_tier"),
      supabaseAdminRest<
        Array<{
          total_tokens: number;
          estimated_cost_usd: number | string;
          status: string;
        }>
      >("ai_usage_logs?select=total_tokens,estimated_cost_usd,status&limit=5000"),
      supabaseAdminRest<Array<{ name: string }>>(
        "inkmotion_api_keys?provider=eq.deepseek&is_active=eq.true&limit=1&select=name"
      ),
    ]);

    if (!profilesRes.ok) {
      supabaseStats.error = profilesRes.error || "Failed reading Supabase";
    } else {
      const profiles = profilesRes.data || [];
      const wallets = walletsRes.data || [];
      const aiLogs = aiRes.data || [];

      supabaseStats.totalUsers = profiles.length;
      supabaseStats.activeProSubscribers = wallets.filter(
        (w) => Number(w.seconds_balance || 0) > 0 || (w.subscription_status === "active" && w.plan_tier !== "free")
      ).length;
      supabaseStats.totalSecondsBalance = wallets.reduce(
        (sum, w) => sum + Number(w.seconds_balance || 0),
        0
      );
      supabaseStats.totalSecondsSpent = wallets.reduce(
        (sum, w) => sum + Number(w.lifetime_seconds_spent || 0),
        0
      );
      supabaseStats.totalAiRequests = aiLogs.length;
      supabaseStats.successfulAiRequests = aiLogs.filter((a) => a.status === "success").length;
      supabaseStats.failedAiRequests = aiLogs.filter((a) => a.status === "failed").length;
      supabaseStats.totalTokens = aiLogs.reduce((sum, a) => sum + Number(a.total_tokens || 0), 0);
      supabaseStats.totalEstimatedCostUsd = Number(
        aiLogs.reduce((sum, a) => sum + Number(a.estimated_cost_usd || 0), 0).toFixed(6)
      );
      supabaseStats.activeApiKeyName = keysRes.data?.[0]?.name || "Cloudflare ENV Fallback";
    }
  }

  const mongoStats = {
    totalMonthlyDocs: 0,
    uniqueInstalls: 0,
    totalSessions: 0,
    totalVideosGenerated: 0,
    totalExports: 0,
    totalErrorsAndCrashes: 0,
    fatalCrashes: 0,
    error: null as string | null,
  };

  if (mongoConfigured) {
    try {
      const client = await getInkMotionMongoClient();
      if (client) {
        const db = client.db("inkmotion_analytics");
        const docs = await db
          .collection("monthly_logs")
          .find(
            {},
            {
              projection: {
                "identity.installId": 1,
                "sessionMetrics.sessionCount": 1,
                "appWorkingStats.videosGenerated": 1,
                "storageAndPermissions.fileSavingStats.exportAttempts": 1,
                errorAndCrashLogs: 1,
              },
            }
          )
          .limit(2000)
          .toArray();

        const installs = new Set<string>();
        for (const doc of docs) {
          const installId = doc?.identity?.installId;
          if (typeof installId === "string" && installId) installs.add(installId);
          mongoStats.totalSessions += Number(doc?.sessionMetrics?.sessionCount || 0);
          mongoStats.totalVideosGenerated += Number(doc?.appWorkingStats?.videosGenerated || 0);
          mongoStats.totalExports += Number(
            doc?.storageAndPermissions?.fileSavingStats?.exportAttempts || 0
          );
          const errs = Array.isArray(doc?.errorAndCrashLogs) ? doc.errorAndCrashLogs : [];
          mongoStats.totalErrorsAndCrashes += errs.length;
          mongoStats.fatalCrashes += errs.filter((e: { isFatalCrash?: boolean }) => e?.isFatalCrash).length;
        }
        mongoStats.totalMonthlyDocs = docs.length;
        mongoStats.uniqueInstalls = installs.size;
      }
    } catch (err) {
      mongoStats.error = err instanceof Error ? err.message : "MongoDB telemetry fetch failed";
    }
  }

  return NextResponse.json({
    ok: true,
    status: {
      supabaseConfigured: supaCfg.configured,
      mongoConfigured,
      workerUrl: process.env.INKMOTION_WORKER_URL || "https://inkmotion-api.primadex-online.workers.dev",
    },
    supabase: supabaseStats,
    mongo: mongoStats,
  });
}
